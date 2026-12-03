import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createDontpadClient, DontpadError, validateTarget, type FetchLike } from "./dontpad-client.ts";

const MIN_INTERVAL_MS = 5_500;
const REPORT_PATH = resolve("docs/reports/poc-evidence.md");
const slug = `dontpad-live-sync-poc-test-${randomBytes(4).toString("hex")}`;
const target = validateTarget(`https://dontpad.com/${slug}`);

type ScenarioStatus = "PASS" | "FAIL" | "SKIPPED";
interface RequestMetric {
  method: string;
  status: number | null;
  latencyMs: number;
  bytes: number;
  errorCategory?: string;
}
interface ScenarioResult {
  name: string;
  status: ScenarioStatus;
  payloadBytes: number | string;
  requests: RequestMetric[];
  detail: string;
}

const allRequests: RequestMetric[] = [];
const scenarios: ScenarioResult[] = [];
let lastStartedAt = 0;
let haltedByRateLimit = false;
let pageInitialized = false;
let currentLastModified = 0;

function wait(ms: number): Promise<void> {
  return new Promise((resolveWait) => setTimeout(resolveWait, ms));
}

const spacedFetch: FetchLike = async (input, init): Promise<Response> => {
  const elapsed = performance.now() - lastStartedAt;
  if (lastStartedAt > 0 && elapsed < MIN_INTERVAL_MS) await wait(MIN_INTERVAL_MS - elapsed);
  lastStartedAt = performance.now();
  const method = init?.method ?? "GET";
  const body = init?.body;
  const bytes = typeof body === "string"
    ? Buffer.byteLength(body, "utf8")
    : body instanceof URLSearchParams
      ? Buffer.byteLength(body.toString(), "utf8")
      : 0;
  const startedAt = performance.now();
  try {
    const response = await fetch(input, init);
    allRequests.push({ method, status: response.status, latencyMs: Math.round(performance.now() - startedAt), bytes });
    if (response.status === 429) haltedByRateLimit = true;
    return response;
  } catch (error: unknown) {
    allRequests.push({
      method,
      status: null,
      latencyMs: Math.round(performance.now() - startedAt),
      bytes,
      errorCategory: error instanceof Error && /redirect/i.test(error.message) ? "redirect_blocked" : "network_error",
    });
    throw error;
  }
};

const client = createDontpadClient(spacedFetch);

function addScenario(name: string, startIndex: number, status: ScenarioStatus, payloadBytes: number | string, detail: string): void {
  scenarios.push({ name, status, payloadBytes, requests: allRequests.slice(startIndex), detail });
}

function errorCategory(error: unknown): string {
  return error instanceof DontpadError ? error.category : "unexpected_error";
}

async function runVerified(name: string, text: string): Promise<void> {
  const startIndex = allRequests.length;
  const bytes = Buffer.byteLength(text, "utf8");
  try {
    const published = await client.publish(target, text, { lastModified: currentLastModified, force: false });
    currentLastModified = published.lastModified;
    const verification = await client.verify(target, text);
    if (!verification.matches) throw new Error("verify_mismatch");
    addScenario(name, startIndex, "PASS", bytes, "publicação e comparação exata/SHA-256 confirmadas");
  } catch (error: unknown) {
    if (errorCategory(error) === "rate_limited") haltedByRateLimit = true;
    addScenario(name, startIndex, "FAIL", bytes, errorCategory(error));
    if (haltedByRateLimit) throw error;
  }
}

async function runConflictScenario(): Promise<void> {
  const startIndex = allRequests.length;
  const staleTimestamp = currentLastModified;
  let bytes = 0;
  try {
    const first = await client.publish(target, "T002 conflict baseline A", { lastModified: currentLastModified, force: false });
    currentLastModified = first.lastModified;
    const second = await client.publish(target, "T002 conflict baseline B", { lastModified: currentLastModified, force: false });
    currentLastModified = second.lastModified;

    let mismatchObserved = false;
    try {
      await client.publish(target, "T002 stale timestamp probe", { lastModified: staleTimestamp, force: false });
    } catch (error: unknown) {
      if (errorCategory(error) === "rate_limited") throw error;
      mismatchObserved = errorCategory(error) === "timestamp_mismatch";
    }

    const forcedText = "T002 force=true overwrite probe";
    bytes = Buffer.byteLength(forcedText, "utf8");
    const forced = await client.publish(target, forcedText, { lastModified: staleTimestamp, force: true });
    currentLastModified = forced.lastModified;
    const verification = await client.verify(target, forcedText);
    if (!verification.matches) throw new Error("verify_mismatch");
    if (!mismatchObserved) throw new Error("stale_timestamp_was_not_rejected");
    addScenario("(f) atualização, conflito de timestamp e force=true", startIndex, "PASS", bytes, "timestamps corretos aceitos; timestamp desatualizado rejeitado; force=true e verify confirmados");
  } catch (error: unknown) {
    if (errorCategory(error) === "rate_limited") haltedByRateLimit = true;
    addScenario("(f) atualização, conflito de timestamp e force=true", startIndex, "FAIL", bytes, errorCategory(error));
    if (haltedByRateLimit) throw error;
  }
}

async function runLive(): Promise<void> {
  try {
    // Leitura inicial para obter o timestamp válido da página exclusiva recém-gerada.
    const initialIndex = allRequests.length;
    try {
      const initial = await client.read(target, 0);
      currentLastModified = initial.lastModified;
      pageInitialized = true;
      addScenario("Preparação: leitura inicial da página exclusiva", initialIndex, "PASS", 0, "timestamp inicial recebido");
    } catch (error: unknown) {
      if (errorCategory(error) === "rate_limited") haltedByRateLimit = true;
      addScenario("Preparação: leitura inicial da página exclusiva", initialIndex, "FAIL", 0, errorCategory(error));
      throw error;
    }
    console.log("Página de teste exclusiva criada; slug omitido dos logs e do relatório.");

    await runVerified("(a) texto simples", "Dontpad Live Sync — teste de texto simples.");
    await runVerified("(b) código Python com indentação de 4 espaços", [
      "def saudacao(nome):",
      "    mensagem = f'Olá, {nome}!'",
      "    return mensagem",
      "",
      "print(saudacao('mundo'))",
    ].join("\n"));
    await runVerified("(c) código SQL", [
      "SELECT id, nome",
      "FROM poc_teste",
      "WHERE ativo = TRUE",
      "ORDER BY nome;",
    ].join("\n"));
    await runVerified("(d) UTF-8 PT-BR, matemática e emojis", "Ação, coração, não: português; ∑ ∞ ≠ ≤ →; 😀 🚀 🧪");
    await runVerified("(e) código com tabulações", "function exemplo() {\n\tconst valor = 42;\n\treturn valor;\n}\n");
    await runConflictScenario();
    await runVerified("(g) conteúdo vazio", "");
    await runVerified("(h1) conteúdo controlado de 16 KiB", "x".repeat(16 * 1024));
    await runVerified("(h2) conteúdo controlado de 64 KiB", "x".repeat(64 * 1024));
  } catch (error: unknown) {
    if (!haltedByRateLimit) {
      const startIndex = allRequests.length;
      addScenario("Execução live", startIndex, "FAIL", "n/a", errorCategory(error));
    }
  } finally {
    if (!haltedByRateLimit && pageInitialized) {
      const startIndex = allRequests.length;
      try {
        const cleanup = await client.publish(target, "", { lastModified: currentLastModified, force: false });
        currentLastModified = cleanup.lastModified;
        const verification = await client.verify(target, "");
        addScenario("(i) limpeza final (conteúdo vazio)", startIndex, verification.matches ? "PASS" : "FAIL", 0,
          verification.matches ? "página deixada vazia e confirmada" : "publicação vazia não foi confirmada");
      } catch (error: unknown) {
        if (errorCategory(error) === "rate_limited") haltedByRateLimit = true;
        addScenario("(i) limpeza final (conteúdo vazio)", startIndex, "FAIL", 0, errorCategory(error));
      }
    } else {
      addScenario("(i) limpeza final (conteúdo vazio)", allRequests.length, "SKIPPED", 0,
        haltedByRateLimit
          ? "não executada após HTTP 429, conforme política de segurança"
          : "não executada porque a leitura inicial não confirmou o estado da página");
    }
  }
}

function markdownCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function renderReport(): string {
  const passed = scenarios.filter((scenario) => scenario.status === "PASS").length;
  const failed = scenarios.filter((scenario) => scenario.status === "FAIL").length;
  const skipped = scenarios.filter((scenario) => scenario.status === "SKIPPED").length;
  const lines = [
    "# Evidências da PoC live — Dontpad Live Sync (T002)",
    "",
    `- Resultado geral: **${failed === 0 && !haltedByRateLimit ? "PASS" : "INCOMPLETO/FAIL"}**` ,
    `- Cenários: ${passed} PASS, ${failed} FAIL, ${skipped} SKIPPED` ,
    `- Requisições reais registradas: ${allRequests.length}`,
    `- Intervalo mínimo configurado entre inícios de requisições: ${MIN_INTERVAL_MS} ms` ,
    `- Página: slug exclusivo de teste, omitido/anonimizado (não registrar URL nem conteúdo no relatório)` ,
    `- HTTP 429 recebido: ${haltedByRateLimit ? "sim; execução suspensa imediatamente, sem novas tentativas" : "não"}`,
    "",
    "| Cenário | Resultado | Payload (bytes UTF-8) | Requisições (método/status/latência) | Observação |",
    "|---|---:|---:|---|---|",
  ];
  for (const scenario of scenarios) {
    const requests = scenario.requests.length === 0
      ? "—"
      : scenario.requests.map((request) => `${request.method}/${request.status ?? "sem HTTP"}/${request.latencyMs} ms${request.errorCategory ? ` (${request.errorCategory})` : ""}`).join("; ");
    lines.push(`| ${markdownCell(scenario.name)} | ${scenario.status} | ${scenario.payloadBytes} | ${markdownCell(requests)} | ${markdownCell(scenario.detail)} |`);
  }
  lines.push("", "## Métricas agregadas", "");
  const validLatencies = allRequests.map((request) => request.latencyMs);
  const averageLatency = validLatencies.length === 0
    ? "n/a"
    : `${(validLatencies.reduce((sum, latency) => sum + latency, 0) / validLatencies.length).toFixed(1)} ms`;
  lines.push(`- Latência média observada no transporte (sem conteúdo): ${averageLatency}`);
  lines.push(`- Status HTTP observados: ${allRequests.map((request) => request.status === null ? "sem resposta HTTP" : String(request.status)).join(", ") || "nenhum"}`);
  lines.push("", "Este relatório contém somente métricas e resultados. Não inclui o slug, a URL da página, texto publicado, hashes do conteúdo ou dados pessoais.", "");
  return lines.join("\n");
}

await runLive();
const plannedScenarios = [
  "(a) texto simples",
  "(b) código Python com indentação de 4 espaços",
  "(c) código SQL",
  "(d) UTF-8 PT-BR, matemática e emojis",
  "(e) código com tabulações",
  "(f) atualização, conflito de timestamp e force=true",
  "(g) conteúdo vazio",
  "(h1) conteúdo controlado de 16 KiB",
  "(h2) conteúdo controlado de 64 KiB",
];
for (const name of plannedScenarios) {
  if (!scenarios.some((scenario) => scenario.name === name)) {
    scenarios.push({
      name,
      status: "SKIPPED",
      payloadBytes: "n/a",
      requests: [],
      detail: haltedByRateLimit ? "suspenso após HTTP 429; nenhuma nova chamada realizada" : "não executado após falha anterior",
    });
  }
}
await mkdir(dirname(REPORT_PATH), { recursive: true });
await writeFile(REPORT_PATH, renderReport(), "utf8");
console.log(`Relatório sanitizado gerado em ${REPORT_PATH}`);
console.log(`Resultado: ${scenarios.filter((scenario) => scenario.status === "PASS").length} PASS, ${scenarios.filter((scenario) => scenario.status === "FAIL").length} FAIL, ${scenarios.filter((scenario) => scenario.status === "SKIPPED").length} SKIPPED; HTTP 429: ${haltedByRateLimit ? "sim" : "não"}.`);
