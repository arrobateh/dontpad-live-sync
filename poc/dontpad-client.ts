import { createHash } from "node:crypto";

export type ErrorCategory =
  | "rate_limited"
  | "timestamp_mismatch"
  | "nesting_limit"
  | "server_error"
  | "client_error"
  | "network_error"
  | "timeout"
  | "invalid_response"
  | "payload_too_large"
  | "redirect_blocked";

export class DontpadError extends Error {
  readonly category: ErrorCategory;
  readonly status?: number;

  constructor(category: ErrorCategory, message: string, status?: number) {
    super(message);
    this.name = "DontpadError";
    this.category = category;
    this.status = status;
  }
}

export interface ReadResult {
  changed: boolean;
  body: string;
  lastModified: number;
  ads?: boolean;
  status: number;
  latencyMs: number;
}

export interface PublishOptions {
  lastModified: number;
  force: boolean;
  maxBytes?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface RequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface PublishResult {
  lastModified: number;
  status: number;
  latencyMs: number;
  bytes: number;
}

export interface VerifyResult {
  matches: boolean;
  expectedSha256: string;
  actualSha256: string;
  bytes: number;
  status: number;
  latencyMs: number;
}

export interface DontpadClient {
  read(target: string, lastModified?: number, options?: RequestOptions): Promise<ReadResult>;
  publish(target: string, text: string, options: PublishOptions): Promise<PublishResult>;
  verify(target: string, expectedText: string, options?: RequestOptions): Promise<VerifyResult>;
}

export type FetchLike = typeof fetch;

const API_BASE = "https://api.dontpad.com";
const DEFAULT_TIMEOUT_MS = 10_000;

/** Valida um link de página e retorna sua forma canônica sem barras finais. */
export function validateTarget(inputUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(inputUrl);
  } catch {
    throw new TypeError("URL de destino inválida");
  }

  if (parsed.protocol !== "https:") throw new TypeError("A URL de destino deve usar HTTPS");
  if (parsed.username !== "" || parsed.password !== "") throw new TypeError("Credenciais embutidas não são permitidas");
  if (parsed.hostname !== "dontpad.com" && parsed.hostname !== "www.dontpad.com") {
    throw new TypeError("Host não autorizado");
  }
  if (parsed.port !== "") throw new TypeError("Portas não padrão não são permitidas");
  if (parsed.search !== "" || parsed.hash !== "") throw new TypeError("Query string e fragmento não são permitidos no destino");

  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  if (normalizedPath === "" || normalizedPath === "/") throw new TypeError("O caminho da página não pode ser vazio");
  return `https://${parsed.hostname}${normalizedPath}`;
}

function apiUrl(target: string, suffix = ""): string {
  const normalizedTarget = validateTarget(target);
  const path = new URL(normalizedTarget).pathname.replace(/^\/+/, "");
  return `${API_BASE}/${path}${suffix}`;
}

function classifyHttpError(status: number, responseText: string): DontpadError {
  let apiError: string | undefined;
  try {
    const parsed: unknown = JSON.parse(responseText);
    if (typeof parsed === "object" && parsed !== null && "error" in parsed) {
      const errorValue: unknown = parsed.error;
      if (typeof errorValue === "string") apiError = errorValue;
    }
  } catch {
    // O corpo textual não altera a classificação HTTP.
  }
  if (status === 429) return new DontpadError("rate_limited", "Dontpad limitou a frequência da requisição", status);
  if (apiError === "update-timestamp-mismatch") return new DontpadError("timestamp_mismatch", "O timestamp enviado não corresponde à página", status);
  if (apiError === "nesting-limit-reached") return new DontpadError("nesting_limit", "O limite de subpáginas foi atingido", status);
  if (status >= 500) return new DontpadError("server_error", `Erro do servidor HTTP ${status}`, status);
  if (status >= 400) return new DontpadError("client_error", `Erro do cliente HTTP ${status}`, status);
  return new DontpadError("invalid_response", `Resposta HTTP inesperada ${status}`, status);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function errorFromFetch(error: unknown): DontpadError {
  const message = error instanceof Error ? error.message : String(error);
  if (/redirect/i.test(message) && /(error|manual|disallow|follow)/i.test(message)) {
    return new DontpadError("redirect_blocked", "Redirecionamento bloqueado pela política da requisição");
  }
  return new DontpadError("network_error", "Falha de rede ao comunicar com Dontpad");
}

async function request(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<{ response: Response; latencyMs: number }> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError("timeoutMs deve ser um número positivo");

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = (): void => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) onExternalAbort();
  else externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

  const startedAt = performance.now();
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new DontpadError("timeout", `A requisição excedeu ${timeoutMs} ms`));
    }, timeoutMs);
  });

  try {
    const responsePromise = fetchImpl(url, { ...init, signal: controller.signal });
    const response = await Promise.race([responsePromise, timeout]);
    return { response, latencyMs: Math.round(performance.now() - startedAt) };
  } catch (error: unknown) {
    if (error instanceof DontpadError) throw error;
    if (timedOut) throw new DontpadError("timeout", `A requisição excedeu ${timeoutMs} ms`);
    throw errorFromFetch(error);
  } finally {
    if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

async function readResponseBody(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    throw new DontpadError("invalid_response", "Não foi possível ler o corpo da resposta", response.status);
  }
}

export function createDontpadClient(fetchImpl: FetchLike = fetch): DontpadClient {
  return {
    async read(target, lastModified = 0, options = {}) {
      if (!Number.isFinite(lastModified) || lastModified < 0) throw new RangeError("lastModified deve ser um número não negativo");
      const url = new URL(apiUrl(target, ".body.json"));
      url.searchParams.set("lastModified", String(lastModified));
      const { response, latencyMs } = await request(
        fetchImpl,
        url.toString(),
        { method: "GET", redirect: "error" },
        options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        options.signal,
      );
      const bodyText = await readResponseBody(response);
      if (!response.ok) throw classifyHttpError(response.status, bodyText);

      let parsed: unknown;
      try {
        parsed = JSON.parse(bodyText);
      } catch {
        throw new DontpadError("invalid_response", "JSON inválido na resposta de leitura", response.status);
      }
      if (
        !isRecord(parsed) ||
        typeof parsed.changed !== "boolean" ||
        (typeof parsed.body !== "string" && parsed.body !== null) ||
        typeof parsed.lastModified !== "number" ||
        !Number.isFinite(parsed.lastModified) ||
        ("ads" in parsed && typeof parsed.ads !== "boolean")
      ) {
        throw new DontpadError("invalid_response", "Formato inválido na resposta de leitura", response.status);
      }
      const result: ReadResult = {
        changed: parsed.changed,
        // A API pode representar a página ainda inexistente como body:null; expõe como conteúdo vazio.
        body: typeof parsed.body === "string" ? parsed.body : "",
        lastModified: parsed.lastModified,
        status: response.status,
        latencyMs,
      };
      if (typeof parsed.ads === "boolean") result.ads = parsed.ads;
      return result;
    },

    async publish(target, text, options) {
      const maxBytes = options.maxBytes ?? 65_536;
      const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
      if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError("maxBytes deve ser um inteiro não negativo");
      if (!Number.isFinite(options.lastModified) || options.lastModified < 0) throw new RangeError("lastModified deve ser um número não negativo");
      const bytes = Buffer.byteLength(text, "utf8");
      if (bytes > maxBytes) throw new DontpadError("payload_too_large", `Payload de ${bytes} bytes excede o limite de ${maxBytes}`);

      const form = new URLSearchParams({ text, lastModified: String(options.lastModified), force: String(options.force) });
      const { response, latencyMs } = await request(
        fetchImpl,
        apiUrl(target),
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: form,
          redirect: "error",
        },
        timeoutMs,
        options.signal,
      );
      const responseText = await readResponseBody(response);
      if (!response.ok) throw classifyHttpError(response.status, responseText);

      let parsed: unknown;
      try {
        parsed = JSON.parse(responseText);
      } catch {
        throw new DontpadError("invalid_response", "JSON inválido na resposta de publicação", response.status);
      }
      if (typeof parsed !== "number" || !Number.isFinite(parsed)) {
        throw new DontpadError("invalid_response", "A publicação não retornou um lastModified numérico", response.status);
      }
      return { lastModified: parsed, status: response.status, latencyMs, bytes };
    },

    async verify(target, expectedText, options = {}) {
      const result = await this.read(target, 0, options);
      const expectedSha256 = createHash("sha256").update(expectedText, "utf8").digest("hex");
      const actualSha256 = createHash("sha256").update(result.body, "utf8").digest("hex");
      return {
        matches: result.body === expectedText && actualSha256 === expectedSha256,
        expectedSha256,
        actualSha256,
        bytes: Buffer.byteLength(result.body, "utf8"),
        status: result.status,
        latencyMs: result.latencyMs,
      };
    },
  };
}
