import test from "node:test";
import assert from "node:assert/strict";
import {
  createDontpadClient,
  DontpadError,
  validateTarget,
  type FetchLike,
} from "./dontpad-client.ts";

const TARGET = "https://dontpad.com/poc-unit-test";

function mockFetch(handler: (url: string, init: RequestInit) => Promise<Response>): FetchLike {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    handler(String(input), init ?? {});
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
}

async function expectCategory(promise: Promise<unknown>, category: DontpadError["category"]): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof DontpadError);
    assert.equal(error.category, category);
    return true;
  });
}

test("validateTarget aceita hosts autorizados e normaliza barras finais", () => {
  assert.equal(validateTarget("https://dontpad.com/alpha/beta///"), "https://dontpad.com/alpha/beta");
  assert.equal(validateTarget("https://www.dontpad.com/alpha/"), "https://www.dontpad.com/alpha");
});

test("validateTarget rejeita HTTP, host falso, credenciais e path vazio", () => {
  for (const input of [
    "http://dontpad.com/page",
    "https://dontpad.com.evil.example/page",
    "https://evil-dontpad.com/page",
    "https://user:pass@dontpad.com/page",
    "https://dontpad.com/",
    "https://dontpad.com",
  ]) {
    assert.throws(() => validateTarget(input), TypeError, input);
  }
});

test("read monta GET com lastModified e valida a resposta", async () => {
  let requestedUrl = "";
  let requestedInit: RequestInit = {};
  const client = createDontpadClient(mockFetch(async (url, init) => {
    requestedUrl = url;
    requestedInit = init;
    return jsonResponse({ changed: true, body: "olá", lastModified: 123, ads: false });
  }));

  const result = await client.read(TARGET, 42);
  assert.match(requestedUrl, /\/poc-unit-test\.body\.json\?lastModified=42$/);
  assert.equal(requestedInit.method, "GET");
  assert.equal(requestedInit.redirect, "error");
  assert.deepEqual({ changed: result.changed, body: result.body, lastModified: result.lastModified, ads: result.ads }, {
    changed: true, body: "olá", lastModified: 123, ads: false,
  });
  assert.equal(result.status, 200);
  assert.ok(result.latencyMs >= 0);
});

test("read classifica JSON malformado como invalid_response", async () => {
  const client = createDontpadClient(mockFetch(async () => new Response("não é JSON")));
  await expectCategory(client.read(TARGET), "invalid_response");
});

test("read normaliza body:null de página ainda vazia para string vazia", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ changed: false, body: null, lastModified: 0 })));
  assert.equal((await client.read(TARGET)).body, "");
});

test("publish envia formulário URL-encoded e retorna timestamp", async () => {
  let requestedUrl = "";
  let requestedInit: RequestInit = {};
  const client = createDontpadClient(mockFetch(async (url, init) => {
    requestedUrl = url;
    requestedInit = init;
    return jsonResponse(456);
  }));

  const result = await client.publish(TARGET, "texto & UTF-8: ç", { lastModified: 123, force: false });
  assert.equal(requestedUrl, "https://api.dontpad.com/poc-unit-test");
  assert.equal(requestedInit.method, "POST");
  assert.equal(requestedInit.redirect, "error");
  assert.equal(new Headers(requestedInit.headers).get("Content-Type"), "application/x-www-form-urlencoded;charset=UTF-8");
  assert.ok(requestedInit.body instanceof URLSearchParams);
  assert.equal(requestedInit.body.get("text"), "texto & UTF-8: ç");
  assert.equal(requestedInit.body.get("lastModified"), "123");
  assert.equal(requestedInit.body.get("force"), "false");
  assert.equal(result.lastModified, 456);
  assert.equal(result.bytes, Buffer.byteLength("texto & UTF-8: ç", "utf8"));
});

test("verify compara texto exato e SHA-256", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ changed: true, body: "linha\n", lastModified: 9 })));
  const result = await client.verify(TARGET, "linha\n");
  assert.equal(result.matches, true);
  assert.equal(result.expectedSha256, result.actualSha256);
  assert.equal(result.bytes, 6);
});

test("verify sinaliza divergência exata", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ changed: true, body: "texto", lastModified: 9 })));
  assert.equal((await client.verify(TARGET, "texto ")).matches, false);
});

test("429 é classificado como rate_limited", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ error: "too-many-requests" }, 429)));
  await expectCategory(client.read(TARGET), "rate_limited");
});

test("resposta 5xx é classificada como server_error", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ error: "unavailable" }, 503)));
  await expectCategory(client.read(TARGET), "server_error");
});

test("update-timestamp-mismatch é classificado", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ error: "update-timestamp-mismatch" }, 409)));
  await expectCategory(client.publish(TARGET, "x", { lastModified: 1, force: false }), "timestamp_mismatch");
});

test("falha de rede é classificada como network_error", async () => {
  const client = createDontpadClient(mockFetch(async () => { throw new TypeError("socket disconnected"); }));
  await expectCategory(client.read(TARGET), "network_error");
});

test("timeout é classificado e aborta o fetch", async () => {
  let wasAborted = false;
  const client = createDontpadClient(mockFetch(async (_url, init) => new Promise<Response>((_resolve, reject) => {
    const signal = init.signal;
    if (signal === undefined) throw new Error("signal ausente");
    signal.addEventListener("abort", () => {
      wasAborted = true;
      reject(new DOMException("Aborted", "AbortError"));
    }, { once: true });
  })));
  await expectCategory(client.read(TARGET, 0, { timeoutMs: 10 }), "timeout");
  assert.equal(wasAborted, true);
});

test("payload acima do limite UTF-8 é rejeitado antes do fetch", async () => {
  let called = false;
  const client = createDontpadClient(mockFetch(async () => {
    called = true;
    return jsonResponse(1);
  }));
  await expectCategory(client.publish(TARGET, "áá", { lastModified: 0, force: false, maxBytes: 3 }), "payload_too_large");
  assert.equal(called, false);
});

test("redirecionamento bloqueado é classificado", async () => {
  const client = createDontpadClient(mockFetch(async () => {
    throw new TypeError("redirect mode is set to error");
  }));
  await expectCategory(client.read(TARGET), "redirect_blocked");
});

test("erro nesting-limit-reached é classificado", async () => {
  const client = createDontpadClient(mockFetch(async () => jsonResponse({ error: "nesting-limit-reached" }, 400)));
  await expectCategory(client.publish(TARGET, "x", { lastModified: 0, force: false }), "nesting_limit");
});
