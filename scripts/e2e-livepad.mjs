/* global fetch, setTimeout, AbortController, TextDecoder */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';

const PORT = process.env.LIVEPAD_E2E_PORT || '18087';
const BASE_URL = process.env.LIVEPAD_E2E_URL || `http://127.0.0.1:${PORT}`;
const PAD_PATH = 'e2e/aula-acessibilidade';

async function waitForHealth(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/healthz`);
      if (res.ok) return;
    } catch {
      // aguarda inicialização
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Servidor LivePad não respondeu em ${url}/healthz`);
}

async function runE2E() {
  let containerName = null;
  if (!process.env.LIVEPAD_E2E_URL) {
    containerName = `livepad-e2e-${Date.now()}`;
    execFileSync('docker', ['build', '-q', '-t', 'livepad-server:e2e', './server'], {
      stdio: 'inherit',
    });
    const proc = spawn(
      'docker',
      [
        'run',
        '--rm',
        '--name',
        containerName,
        '-p',
        `127.0.0.1:${PORT}:8080`,
        '-e',
        'LIVEPAD_ADDR=:8080',
        'livepad-server:e2e',
      ],
      { stdio: 'ignore' },
    );
    proc.unref();
  }

  try {
    await waitForHealth(BASE_URL);

    // 1. Página HTML somente leitura com semântica, CSP, controles acessíveis e pausa local
    const htmlRes = await fetch(`${BASE_URL}/${PAD_PATH}`);
    assert.equal(htmlRes.status, 200);
    const csp = htmlRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("style-src 'nonce-"), 'CSP deve exigir nonce em style-src');
    assert.ok(!csp.includes('unsafe-inline'), 'CSP não pode permitir unsafe-inline');
    const html = await htmlRes.text();
    assert.ok(html.includes('<pre class="code-pre"><code id="codeLines"></code></pre>'));
    assert.ok(html.includes('role="group"'));
    assert.ok(html.includes('<select id="fontSize"'));
    assert.ok(html.includes('id="pauseUpdates"'));
    assert.ok(html.includes('id="liveAnnouncer"'));
    assert.ok(!html.includes('role="spinbutton"'));

    // 2. Claim-on-first-write (simulando 1ª publicação da extensão VS Code com languageId)
    const v1Content = 'def saudacao(nome):\n    return f"Olá, {nome}!"\n';
    const claimRes = await fetch(`${BASE_URL}/api/v1/pads/${PAD_PATH}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: v1Content,
        expectedVersion: 0,
        force: false,
        languageId: 'python',
      }),
    });
    assert.equal(claimRes.status, 201);
    const claimData = await claimRes.json();
    assert.equal(claimData.version, 1);
    assert.ok(typeof claimData.writeToken === 'string' && claimData.writeToken.length >= 32);

    // 3. Outro usuário sem token recebe 403 (proteção de escrita)
    const unauthRes = await fetch(`${BASE_URL}/api/v1/pads/${PAD_PATH}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'vandalismo', expectedVersion: 1, force: true }),
    });
    assert.equal(unauthRes.status, 403);

    // 4. Atualização autenticada com o token da página e verificação via SSE + GET
    const sseController = new AbortController();
    const sseRes = await fetch(`${BASE_URL}/api/v1/pads/${PAD_PATH}/events`, {
      headers: { Accept: 'text/event-stream' },
      signal: sseController.signal,
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();

    const v2Content = 'def saudacao(nome):\n    return f"Bem-vindo, {nome}!"\n';
    const updateRes = await fetch(`${BASE_URL}/api/v1/pads/${PAD_PATH}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${claimData.writeToken}`,
      },
      body: JSON.stringify({
        content: v2Content,
        expectedVersion: 1,
        force: false,
        languageId: 'python',
      }),
    });
    assert.equal(updateRes.status, 200);
    const updateData = await updateRes.json();
    assert.equal(updateData.version, 2);
    assert.equal('writeToken' in updateData, false);

    let sseBuffer = '';
    const sseDeadline = Date.now() + 5000;
    while (Date.now() < sseDeadline && !sseBuffer.includes('Bem-vindo')) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
    }
    sseController.abort();
    assert.ok(sseBuffer.includes('Bem-vindo'), 'SSE deve entregar a atualização v2 em tempo real');
    assert.ok(!sseBuffer.includes(claimData.writeToken), 'SSE nunca pode expor writeToken');

    const getRes = await fetch(`${BASE_URL}/api/v1/pads/${PAD_PATH}`);
    assert.equal(getRes.status, 200);
    const padJson = await getRes.json();
    assert.equal(padJson.content, v2Content);
    assert.equal(padJson.languageId, 'python');
    assert.equal('writeTokenHash' in padJson, false);

    console.log(
      'E2E_LIVEPAD_PASS: HTML/CSP + claim-on-first-write + 403 guard + authenticated update + SSE verified.',
    );
  } finally {
    if (containerName) {
      try {
        execFileSync('docker', ['rm', '-f', containerName], { stdio: 'ignore' });
      } catch {
        // container já encerrado
      }
    }
  }
}

runE2E().catch((err) => {
  console.error(err);
  process.exit(1);
});
