import { describe, expect, it } from 'vitest';
import { PrivacyGuardService } from '../../src/application/services/privacy-guard';
import { SyncEngine } from '../../src/application/services/sync-engine';
import type { Clock, TimerHandle } from '../../src/ports/clock';
import { HttpClient } from '../../src/infrastructure/http/http-client';
import { SanitizedLogger } from '../../src/infrastructure/logging/sanitized-logger';
import { DontpadProvider } from '../../src/infrastructure/providers/dontpad/dontpad-provider';
import { MockDontpadFetch } from '../fixtures/mock-dontpad-fetch';

const PAGE_PATH = 'integration-private-classroom';
const DOCUMENT_URI = 'file:///workspace/lesson.txt';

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

function integrationFixture() {
  const clock = new FakeClock();
  const mockFetch = new MockDontpadFetch();
  const lines: string[] = [];
  const logger = new SanitizedLogger('debug', (line) => lines.push(line));
  const provider = new DontpadProvider({
    httpClient: new HttpClient({ fetchImpl: mockFetch.fetch, clock }),
  });
  const target = provider.validateTarget({ baseUrl: 'https://dontpad.com/', pagePath: PAGE_PATH });
  const engine = new SyncEngine({
    provider,
    privacyGuard: new PrivacyGuardService(),
    clock,
    logger,
    scheduler: { debounceMs: 200, minIntervalMs: 5500, maxWaitMs: 6000 },
    sessionIdFactory: () => 'integration-session',
  });
  return { clock, mockFetch, logger, lines, provider, target, engine };
}

async function settleMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('integração SyncEngine + DontpadProvider offline', () => {
  it('faz bootstrap, debounce, publicação, deduplicação e conflito resolvido por forceOverwriteOnce', async () => {
    const fixture = integrationFixture();
    const { engine, clock, mockFetch, target } = fixture;
    const initial = await engine.start({
      target,
      document: { uri: DOCUMENT_URI, languageId: 'plaintext' },
      initialContent: '',
      initialVersion: 1,
    });
    expect(initial.status).toBe('started');
    expect(mockFetch.calls[0]?.method).toBe('GET');

    const firstEdit = 'classroom exercise content';
    engine.handleDocumentChange(DOCUMENT_URI, firstEdit, 2);
    await clock.advance(199);
    expect(mockFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(0);
    await clock.advance(1);
    expect(mockFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(mockFetch.getRemote(PAGE_PATH).body).toBe(firstEdit);
    expect(engine.stateMachine.state).toBe('SYNCED');

    engine.handleDocumentChange(DOCUMENT_URI, firstEdit, 3);
    await clock.advance(200);
    expect(mockFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);

    mockFetch.setRemote(PAGE_PATH, 'external edit', 10);
    engine.handleDocumentChange(DOCUMENT_URI, 'updated classroom content', 4);
    await clock.advance(5500);
    expect(engine.stateMachine.state).toBe('CONFLICT');
    expect(mockFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(2);

    const forcedOverwrite = engine.forceOverwriteOnce();
    await clock.advance(5300);
    await forcedOverwrite;
    expect(mockFetch.getRemote(PAGE_PATH).body).toBe('updated classroom content');
    expect(
      mockFetch.calls
        .filter((call) => call.method === 'POST')
        .at(-1)
        ?.body?.get('force'),
    ).toBe('true');
    expect(engine.stateMachine.state).toBe('SYNCED');

    const privateText = 'updated classroom content';
    const secret = 'token-private-value-never-log-this';
    fixture.logger.info('sanitized integration telemetry', {
      content: privateText,
      token: secret,
      endpoint: target.canonicalUrl,
      status: 200,
    });
    expect(fixture.lines.join('\n')).not.toContain(privateText);
    expect(fixture.lines.join('\n')).not.toContain(secret);
    expect(fixture.lines.join('\n')).not.toContain(PAGE_PATH);
    expect(fixture.lines.join('\n')).toContain('https://dontpad.com/***');
    expect(
      mockFetch.calls.every((call) => new URL(call.url).origin === 'https://api.dontpad.com'),
    ).toBe(true);
  });

  it('suspende imediatamente em RATE_LIMITED ao receber 429, sem retry automático', async () => {
    const { engine, clock, mockFetch, target } = integrationFixture();
    await engine.start({
      target,
      document: { uri: DOCUMENT_URI, languageId: 'plaintext' },
      initialContent: '',
      initialVersion: 1,
    });
    mockFetch.enqueueResponse('POST', 429, { error: 'slow-down' }, { 'Retry-After': '60' });
    engine.handleDocumentChange(DOCUMENT_URI, 'safe classroom note', 2);
    await clock.advance(200);

    expect(engine.stateMachine.state).toBe('RATE_LIMITED');
    expect(mockFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    await clock.advance(60000);
    expect(mockFetch.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });
});
