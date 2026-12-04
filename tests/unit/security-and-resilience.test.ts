import { describe, expect, it } from 'vitest';
import { PrivacyGuardService } from '../../src/application/services/privacy-guard';
import { RetryPolicy } from '../../src/application/services/retry-policy';
import { SyncEngine } from '../../src/application/services/sync-engine';
import { PayloadLimitError, UnauthorizedEndpointError } from '../../src/domain/errors';
import type { Clock, TimerHandle } from '../../src/ports/clock';
import { HttpClient, MAX_HTTP_RESPONSE_BYTES } from '../../src/infrastructure/http/http-client';
import { SanitizedLogger } from '../../src/infrastructure/logging/sanitized-logger';
import { DontpadProvider } from '../../src/infrastructure/providers/dontpad/dontpad-provider';
import { MockDontpadFetch } from '../fixtures/mock-dontpad-fetch';

const PAGE_PATH = 'security-resilience-private-classroom';
const DOCUMENT_URI = 'file:///workspace/lesson.ts';
const BASE_URL = 'https://dontpad.com/';

class FakeClock implements Clock {
  private time = 0;
  private nextId = 0;
  private readonly timers = new Map<number, { at: number; callback: () => void }>();

  now(): number {
    return this.time;
  }

  setTimeout(callback: () => void, delayMs: number): TimerHandle {
    const id = ++this.nextId;
    this.timers.set(id, { at: this.time + Math.max(0, delayMs), callback });
    return id as unknown as TimerHandle;
  }

  clearTimeout(handle: TimerHandle): void {
    this.timers.delete(handle as unknown as number);
  }

  async advance(ms: number): Promise<void> {
    const until = this.time + ms;
    while (true) {
      const due = [...this.timers.entries()]
        .filter(([, timer]) => timer.at <= until)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!due) break;
      this.time = due[1].at;
      this.timers.delete(due[0]);
      due[1].callback();
      await settleMicrotasks();
    }
    this.time = until;
    await settleMicrotasks();
  }
}

function securityFixture(
  options: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    retryPolicy?: RetryPolicy;
  } = {},
) {
  const clock = new FakeClock();
  const mockDontpadFetch = new MockDontpadFetch();
  const logs: string[] = [];
  const logger = new SanitizedLogger('debug', (line) => logs.push(line));
  const httpClient = new HttpClient({
    fetchImpl: options.fetchImpl ?? mockDontpadFetch.fetch,
    clock,
    timeoutMs: options.timeoutMs,
  });
  const provider = new DontpadProvider({ httpClient });
  const target = provider.validateTarget({ baseUrl: BASE_URL, pagePath: PAGE_PATH });
  const engine = new SyncEngine({
    provider,
    privacyGuard: new PrivacyGuardService(),
    clock,
    logger,
    retryPolicy:
      options.retryPolicy ??
      new RetryPolicy({ initialDelayMs: 11000, minDelayMs: 5500, randomFn: () => 0 }),
    scheduler: { debounceMs: 200, minIntervalMs: 5500, maxWaitMs: 6000 },
    sessionIdFactory: () => 'security-resilience-session',
  });
  return { clock, engine, httpClient, logs, mockDontpadFetch, provider, target };
}

async function start(fixture: ReturnType<typeof securityFixture>, content = '') {
  return fixture.engine.start({
    target: fixture.target,
    document: { uri: DOCUMENT_URI, languageId: 'typescript' },
    initialContent: content,
    initialVersion: 1,
  });
}

async function settleMicrotasks(): Promise<void> {
  for (let index = 0; index < 8; index += 1) await Promise.resolve();
}

describe('Segurança e resiliência integradas offline', () => {
  it.each([
    ['esquema HTTP', 'http://dontpad.com/', 'safe-page'],
    ['credenciais na URL', 'https://teacher:password@dontpad.com/', 'safe-page'],
    ['porta explícita', 'https://dontpad.com:443/', 'safe-page'],
    ['segmento relativo ..', BASE_URL, 'class/..'],
    ['barras duplas internas', BASE_URL, 'class//lesson'],
    ['percent-encoding de ..', BASE_URL, 'class/%2e%2e'],
    ['percent-encoding de barra', BASE_URL, 'class%2flesson'],
    ['segmento policy codificado', BASE_URL, 'policy%2dcontent'],
    ['sufixo .json codificado', BASE_URL, 'foo.js%6fn'],
    ['homógrafo Unicode', BASE_URL, 'pаypal'],
    ['controle C0', BASE_URL, 'class\u0001room'],
    ['controle C1', BASE_URL, 'class\u0085room'],
  ])('rejeita bypass de URL/path: %s antes de qualquer fetch', (_case, baseUrl, pagePath) => {
    const fixture = securityFixture();

    expect(() => fixture.provider.validateTarget({ baseUrl, pagePath })).toThrow();
    expect(fixture.mockDontpadFetch.calls).toHaveLength(0);
  });

  it.each([301, 302])('bloqueia redirect HTTP %i sem seguir o destino', async (status) => {
    const fixture = securityFixture({
      fetchImpl: async () =>
        new Response('redirect target must not be followed', {
          status,
          headers: { Location: 'https://attacker.example/collect' },
        }),
    });

    await expect(
      fixture.httpClient.getText('https://api.dontpad.com/redirect-test'),
    ).rejects.toBeInstanceOf(UnauthorizedEndpointError);
  });

  it.each([
    {
      description: 'arquivo .env',
      uri: 'file:///workspace/.env',
      content: 'SAFE_VALUE=classroom-only',
      secret: 'SAFE_VALUE=classroom-only',
    },
    {
      description: 'arquivo *.pem',
      uri: 'file:///workspace/certs/classroom.pem',
      content: '-----BEGIN CERTIFICATE-----',
      secret: '-----BEGIN CERTIFICATE-----',
    },
    {
      description: '.ssh/id_rsa',
      uri: 'file:///workspace/.ssh/id_rsa',
      content: 'PRIVATE KEY MATERIAL SHOULD NEVER LEAVE LOCAL MACHINE',
      secret: 'PRIVATE KEY MATERIAL SHOULD NEVER LEAVE LOCAL MACHINE',
    },
    {
      description: 'chave AWS',
      uri: DOCUMENT_URI,
      content: 'const accessKey = "AKIAIOSFODNN7EXAMPLE";',
      secret: 'AKIAIOSFODNN7EXAMPLE',
    },
    {
      description: 'JWT',
      uri: DOCUMENT_URI,
      content: 'const jwt = "eyJhbGci.eyJzdWIi.c2lnbmF0dXJl";',
      secret: 'eyJhbGci.eyJzdWIi.c2lnbmF0dXJl',
    },
    {
      description: 'connection string com senha',
      uri: DOCUMENT_URI,
      content: 'postgres://teacher:db-private-password@db.example/classroom',
      secret: 'db-private-password',
    },
  ])(
    'bloqueia $description antes de fetch e não registra segredo nem pagePath',
    async (scenario) => {
      const fixture = securityFixture();

      await expect(
        fixture.engine.start({
          target: fixture.target,
          document: { uri: scenario.uri, languageId: 'plaintext' },
          initialContent: scenario.content,
          initialVersion: 1,
        }),
      ).rejects.toThrow();

      expect(fixture.engine.stateMachine.state).toBe('BLOCKED');
      expect(fixture.mockDontpadFetch.calls).toHaveLength(0);
      const output = fixture.logs.join('\n');
      expect(output).not.toContain(scenario.secret);
      expect(output).not.toContain(scenario.content);
      expect(output).not.toContain(PAGE_PATH);
    },
  );

  it('mantém o pinning: mudanças em .env e em outro .ts nunca publicam', async () => {
    const fixture = securityFixture();
    fixture.mockDontpadFetch.setRemote(PAGE_PATH, 'safe initial source');
    await start(fixture, 'safe initial source');

    fixture.engine.handleDocumentChange(
      'file:///workspace/.env',
      'AWS_SECRET_ACCESS_KEY=AKIAIOSFODNN7EXAMPLE',
      2,
    );
    fixture.engine.handleDocumentChange('file:///workspace/other.ts', 'other file content', 3);
    await fixture.clock.advance(20000);

    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(0);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'GET')).toHaveLength(1);
    expect(fixture.mockDontpadFetch.getRemote(PAGE_PATH).body).toBe('safe initial source');
  });

  it('suspende imediatamente em RATE_LIMITED no HTTP 429 sem retries automáticos', async () => {
    const fixture = securityFixture();
    await start(fixture);
    fixture.mockDontpadFetch.enqueueResponse(
      'POST',
      429,
      { error: 'slow-down' },
      { 'Retry-After': '60' },
    );
    fixture.engine.handleDocumentChange(DOCUMENT_URI, 'safe classroom note', 2);
    await fixture.clock.advance(200);

    expect(fixture.engine.stateMachine.state).toBe('RATE_LIMITED');
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    await fixture.clock.advance(60000);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('aplica Equal Jitter mínimo de 5500 ms em HTTP 503 e encerra após 3 tentativas', async () => {
    const fixture = securityFixture();
    await start(fixture);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      fixture.mockDontpadFetch.enqueueResponse('POST', 503, { error: 'unavailable' });
    }
    fixture.engine.handleDocumentChange(DOCUMENT_URI, 'safe retry content', 2);
    await fixture.clock.advance(200);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);

    await fixture.clock.advance(5499);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    await fixture.clock.advance(1);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(2);

    await fixture.clock.advance(10999);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(2);
    await fixture.clock.advance(1);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(3);

    await fixture.clock.advance(120000);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(3);
    expect(fixture.engine.stateMachine.state).toBe('ERROR');
  });

  it('reconcilia TimeoutError após gravação remota e marca SYNCED sem falso conflito', async () => {
    const mockDontpadFetch = new MockDontpadFetch();
    let stallAfterSuccessfulPost = true;
    const fetchImpl: typeof fetch = async (input, init = {}) => {
      if ((init.method ?? 'GET').toUpperCase() === 'POST' && stallAfterSuccessfulPost) {
        stallAfterSuccessfulPost = false;
        await mockDontpadFetch.fetch(input, init);
        return new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('aborted after remote write', 'AbortError')),
            { once: true },
          );
        });
      }
      return mockDontpadFetch.fetch(input, init);
    };
    const fixture = securityFixture({ fetchImpl, timeoutMs: 1000 });
    await start(fixture);
    fixture.engine.handleDocumentChange(DOCUMENT_URI, 'written before timeout', 2);
    await fixture.clock.advance(200);
    await settleMicrotasks();
    expect(mockDontpadFetch.getRemote(PAGE_PATH).body).toBe('written before timeout');

    await fixture.clock.advance(1000);
    expect(fixture.engine.stateMachine.state).toBe('OFFLINE');
    await fixture.clock.advance(5500);

    expect(fixture.engine.stateMachine.state).toBe('SYNCED');
    expect(fixture.engine.session?.lastModified).toBe(1);
    expect(mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(mockDontpadFetch.calls.filter((call) => call.method === 'GET')).toHaveLength(2);
    expect(fixture.engine.stateMachine.state).not.toBe('CONFLICT');
  });

  it('pausa em CONFLICT para HTTP 400 e resolve com forceOverwriteOnce() uma única vez', async () => {
    const fixture = securityFixture();
    await start(fixture);
    fixture.mockDontpadFetch.setRemote(PAGE_PATH, 'external edit', 10);
    fixture.engine.handleDocumentChange(DOCUMENT_URI, 'teacher update', 2);
    await fixture.clock.advance(200);

    expect(fixture.engine.stateMachine.state).toBe('CONFLICT');
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(fixture.engine.session?.lastModified).toBe(0);

    const forceOverwrite = fixture.engine.forceOverwriteOnce();
    await fixture.clock.advance(5500);
    await forceOverwrite;

    const posts = fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[1]?.body?.get('force')).toBe('true');
    expect(fixture.mockDontpadFetch.getRemote(PAGE_PATH).body).toBe('teacher update');
    expect(fixture.engine.stateMachine.state).toBe('SYNCED');
  });

  it('rejeita HTTP 200 com HTML de captive portal e preserva lastModified', async () => {
    const fixture = securityFixture();
    fixture.mockDontpadFetch.setRemote(PAGE_PATH, '', 17);
    await start(fixture);
    fixture.mockDontpadFetch.enqueueResponse(
      'POST',
      200,
      '<html><title>School captive portal</title><body>Sign in</body></html>',
    );
    fixture.engine.handleDocumentChange(DOCUMENT_URI, 'safe content', 2);
    await fixture.clock.advance(200);

    expect(fixture.engine.stateMachine.state).toBe('ERROR');
    expect(fixture.engine.session?.lastModified).toBe(17);
    expect(fixture.mockDontpadFetch.getRemote(PAGE_PATH).lastModified).toBe(17);
    expect(fixture.mockDontpadFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('bloqueia respostas HTTP acima de 256 KiB no HttpClient', async () => {
    const fixture = securityFixture({
      fetchImpl: async () => new Response('x'.repeat(MAX_HTTP_RESPONSE_BYTES + 1)),
    });

    await expect(
      fixture.httpClient.getText('https://api.dontpad.com/oversized-response'),
    ).rejects.toBeInstanceOf(PayloadLimitError);
  });
});
