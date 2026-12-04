import { describe, expect, it } from 'vitest';
import type { Clock, TimerHandle } from '../../src/ports/clock';
import type { Logger } from '../../src/ports/logger';
import type { PrivacyGuard } from '../../src/ports/privacy-guard';
import type { PublishingProvider } from '../../src/ports/publishing-provider';
import type { PinnedDocumentRef, PublishResult, ReadResult } from '../../src/domain/types/sync';
import type { ValidatedTarget } from '../../src/domain/types/target';
import { SyncEngine } from '../../src/application/services/sync-engine';
import { PrivacyGuardService } from '../../src/application/services/privacy-guard';
import { RetryPolicy } from '../../src/application/services/retry-policy';
import { ConflictError, NetworkError, TimeoutError } from '../../src/domain/errors';
import { createDocumentSnapshot } from '../../src/domain/entities/document-snapshot';

class FakeClock implements Clock {
  private time = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; callback: () => void }>();

  now(): number {
    return this.time;
  }

  setTimeout(callback: () => void, delayMs: number): TimerHandle {
    const id = this.nextId++;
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
      await microtasks();
    }
    this.time = until;
    await microtasks();
  }
}

async function microtasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

const target: ValidatedTarget = {
  providerId: 'dontpad',
  baseUrl: 'https://dontpad.com/',
  pagePath: 'lesson',
  canonicalUrl: 'https://dontpad.com/lesson',
  maskedPath: '***',
};
const document: PinnedDocumentRef = {
  uri: 'file:///workspace/lesson.txt',
  languageId: 'python',
};

class MockPublishingProvider implements PublishingProvider {
  readonly id = 'mock';
  reads: Array<{
    target: ValidatedTarget;
    options?: { lastModified?: number; signal?: AbortSignal };
  }> = [];
  publishes: Array<{ content: string; force: boolean; languageId?: string; at: number }> = [];
  publishLastModified: number[] = [];
  remoteBody = '';
  remoteLastModified = 7;
  publishImpl: (() => Promise<PublishResult>) | null = null;
  clock: Clock;

  constructor(clock: Clock) {
    this.clock = clock;
  }

  getEndpointPresets() {
    return [];
  }
  validateTarget() {
    return target;
  }
  getCapabilities() {
    return {
      id: this.id,
      supportsRemoteRead: true,
      supportsVerify: false,
      supportsForcePublish: true,
      maxContentBytes: 65536,
      minSyncIntervalMs: 5500,
    };
  }
  async read(
    readTarget: ValidatedTarget,
    options?: { lastModified?: number; signal?: AbortSignal },
  ): Promise<ReadResult> {
    this.reads.push({ target: readTarget, options });
    return {
      changed: true,
      body: this.remoteBody,
      lastModified: this.remoteLastModified,
      status: 200,
      latencyMs: 0,
    };
  }
  async publish(
    _target: ValidatedTarget,
    content: string,
    options: { force: boolean; languageId?: string; lastModified: number },
  ): Promise<PublishResult> {
    this.publishes.push({
      content,
      force: options.force,
      languageId: options.languageId,
      at: this.clock.now(),
    });
    this.publishLastModified.push(options.lastModified);
    if (this.publishImpl) return this.publishImpl();
    return {
      lastModified: this.publishes.length + 7,
      status: 200,
      latencyMs: 0,
      bytes: Buffer.byteLength(content),
    };
  }
}

class MockLogger implements Logger {
  entries: string[] = [];
  debug(message: string) {
    this.entries.push(message);
  }
  info(message: string) {
    this.entries.push(message);
  }
  warn(message: string) {
    this.entries.push(message);
  }
  error(message: string) {
    this.entries.push(message);
  }
}

function allowedPrivacy(): PrivacyGuard {
  return { check: () => ({ allowed: true }) };
}

function engineFixture(
  options: {
    clock?: FakeClock;
    provider?: MockPublishingProvider;
    privacyGuard?: PrivacyGuard;
    logger?: MockLogger;
    minIntervalMs?: number;
    debounceMs?: number;
    maxWaitMs?: number;
    retryPolicy?: RetryPolicy;
  } = {},
) {
  const clock = options.clock ?? new FakeClock();
  const provider = options.provider ?? new MockPublishingProvider(clock);
  const logger = options.logger ?? new MockLogger();
  const engine = new SyncEngine({
    provider,
    privacyGuard: options.privacyGuard ?? allowedPrivacy(),
    clock,
    logger,
    retryPolicy: options.retryPolicy,
    scheduler: {
      debounceMs: options.debounceMs ?? 1500,
      minIntervalMs: options.minIntervalMs ?? 10000,
      maxWaitMs: options.maxWaitMs ?? 15000,
    },
    sessionIdFactory: (() => {
      let id = 0;
      return () => `session-${++id}`;
    })(),
  });
  return { clock, provider, logger, engine };
}

async function start(fixture: ReturnType<typeof engineFixture>, content = '') {
  return fixture.engine.start({ target, document, initialContent: content, initialVersion: 1 });
}

describe('SyncEngine', () => {
  it('normaliza line endings e deduplica sem POST quando o conteúdo remoto já coincide', async () => {
    const fixture = engineFixture();
    fixture.provider.remoteBody = 'a\r\nb';
    await start(fixture, 'a\nb');
    await fixture.clock.advance(20000);
    expect(fixture.provider.publishes).toHaveLength(0);

    const snapshot = createDocumentSnapshot({
      documentUri: document.uri,
      content: 'a\r\nb',
      version: 2,
      capturedAt: 0,
    });
    expect(snapshot.content).toBe('a\nb');
    expect(snapshot.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(snapshot.utf8Bytes).toBe(3);
    expect(fixture.engine.session?.lastSyncedHash).toBe(snapshot.sha256);
  });

  it('ignora alterações em URI diferente da URI pinada', async () => {
    const fixture = engineFixture();
    fixture.provider.remoteBody = 'same';
    await start(fixture, 'same');
    fixture.engine.handleDocumentChange('file:///workspace/other.txt', 'other', 2);
    await fixture.clock.advance(20000);
    expect(fixture.provider.publishes).toHaveLength(0);
  });

  it('aplica debounce e maxWait durante digitação contínua', async () => {
    const fixture = engineFixture({ maxWaitMs: 5000, minIntervalMs: 5500 });
    await start(fixture, 'base');
    for (let version = 2; version <= 7; version += 1) {
      fixture.engine.handleDocumentChange(document.uri, `v${version}`, version);
      await fixture.clock.advance(1000);
    }
    expect(fixture.provider.publishes).toHaveLength(1);
    expect(fixture.provider.publishes[0]?.content).toBe('v6');
    expect(fixture.provider.publishes[0]?.languageId).toBe('python');
  });

  it('respeita o intervalo mínimo também em syncNow()', async () => {
    const fixture = engineFixture();
    await start(fixture, 'first');
    await fixture.clock.advance(1500);
    expect(fixture.provider.publishes).toHaveLength(1);
    fixture.engine.handleDocumentChange(document.uri, 'second', 2);
    fixture.engine.syncNow();
    await fixture.clock.advance(9999);
    expect(fixture.provider.publishes).toHaveLength(1);
    await fixture.clock.advance(1);
    expect(fixture.provider.publishes).toHaveLength(2);
  });

  it('preserva lastFlushAt global ao trocar de sessão no mesmo SyncEngine', async () => {
    const fixture = engineFixture({ minIntervalMs: 10000 });
    await start(fixture, 'first');
    await fixture.clock.advance(1500);
    expect(fixture.provider.publishes).toHaveLength(1);

    fixture.engine.stop();
    await start(fixture, 'second');
    await fixture.clock.advance(9999);
    expect(fixture.provider.publishes).toHaveLength(1);
    await fixture.clock.advance(1);
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishes[1]?.at).toBe(11500);
  });

  it('coalesce v1–v4 e mantém single-flight durante POST em andamento', async () => {
    const fixture = engineFixture({ minIntervalMs: 5500 });
    let resolveFirst!: (result: PublishResult) => void;
    fixture.provider.publishImpl = () =>
      new Promise((resolve) => {
        resolveFirst = resolve;
      });
    await start(fixture, 'v0');
    await fixture.clock.advance(1500);
    expect(fixture.provider.publishes).toHaveLength(1);
    for (let version = 1; version <= 4; version += 1) {
      fixture.engine.handleDocumentChange(document.uri, `v${version}`, version + 1);
    }
    expect(fixture.provider.publishes).toHaveLength(1);
    resolveFirst({ lastModified: 8, status: 200, latencyMs: 0, bytes: 2 });
    await microtasks();
    await fixture.clock.advance(5500);
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishes[1]?.content).toBe('v4');
  });

  it('exige confirmação para conteúdo remoto pré-existente e permite sobrescrita pontual', async () => {
    const fixture = engineFixture();
    fixture.provider.remoteBody = 'remote';
    const result = await start(fixture, 'local');
    expect(result).toEqual({ status: 'needs_confirmation', remoteHasContent: true });
    expect(fixture.provider.publishes).toHaveLength(0);
    await fixture.engine.forceOverwriteOnce();
    expect(fixture.provider.publishes).toEqual([
      { content: 'local', force: true, languageId: 'python', at: 0 },
    ]);
    expect(fixture.engine.session?.lastModified).toBe(8);
    fixture.engine.handleDocumentChange(document.uri, 'later edit', 2);
    await fixture.clock.advance(10000);
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishes[1]?.force).toBe(false);
  });

  it('aplica piso minIntervalMs ao forceOverwriteOnce após uma publicação', async () => {
    const fixture = engineFixture({ minIntervalMs: 5500 });
    await start(fixture, 'local');
    fixture.provider.publishImpl = async () => {
      throw new ConflictError('conflict');
    };
    await fixture.clock.advance(1500);
    expect(fixture.engine.stateMachine.state).toBe('CONFLICT');

    fixture.provider.publishImpl = null;
    const forced = fixture.engine.forceOverwriteOnce();
    await microtasks();
    expect(fixture.provider.publishes).toHaveLength(1);
    await fixture.clock.advance(5499);
    expect(fixture.provider.publishes).toHaveLength(1);
    await fixture.clock.advance(1);
    await forced;
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishes[1]?.at).toBe(7000);
    expect(fixture.provider.publishes[1]?.force).toBe(true);
  });

  it('revalida o snapshot mais recente no PrivacyGuard antes de sobrescrever', async () => {
    let checks = 0;
    const privacyGuard: PrivacyGuard = {
      check: () => ({ allowed: ++checks < 3 }),
    };
    const fixture = engineFixture({ privacyGuard });
    fixture.provider.remoteBody = 'remote';
    await start(fixture, 'initial');
    fixture.engine.handleDocumentChange(document.uri, 'latest', 2);

    await expect(fixture.engine.forceOverwriteOnce()).rejects.toThrow();
    expect(fixture.provider.publishes).toHaveLength(0);
    expect(fixture.engine.stateMachine.state).toBe('BLOCKED');
  });

  it('bloqueia instructor_override antes do bootstrap e aceita depois', async () => {
    const fixture = engineFixture();
    expect(() => fixture.engine.setConflictPolicy('instructor_override')).toThrow();
    await start(fixture, 'safe');
    expect(() => fixture.engine.setConflictPolicy('instructor_override')).not.toThrow();
    expect(fixture.engine.session?.conflictPolicy).toBe('instructor_override');
  });

  it('trata ConflictError em safe como CONFLICT sem retry e resolve com um clique forçado', async () => {
    const fixture = engineFixture();
    await start(fixture, 'conflicting edit');
    fixture.provider.publishImpl = async () => {
      throw new ConflictError('conflict');
    };
    await fixture.clock.advance(1500);
    expect(fixture.engine.stateMachine.state).toBe('CONFLICT');
    expect(fixture.provider.publishes).toHaveLength(1);
    fixture.provider.publishImpl = null;
    const forceOverwrite = fixture.engine.forceOverwriteOnce();
    await fixture.clock.advance(10000);
    await forceOverwrite;
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishes[1]?.force).toBe(true);
    expect(fixture.engine.stateMachine.state).toBe('SYNCED');
  });

  it('repete NetworkError com backoff exponencial até a terceira tentativa', async () => {
    const fixture = engineFixture({
      minIntervalMs: 5500,
      retryPolicy: new RetryPolicy({ randomFn: () => 1 }),
    });
    let attempts = 0;
    fixture.provider.publishImpl = async () => {
      attempts += 1;
      if (attempts < 3) throw new NetworkError('offline');
      return { lastModified: 9, status: 200, latencyMs: 0, bytes: 6 };
    };
    await start(fixture, 'retry me');
    await fixture.clock.advance(1500);
    expect(attempts).toBe(1);
    expect(fixture.engine.stateMachine.state).toBe('OFFLINE');
    await fixture.clock.advance(5500);
    expect(attempts).toBe(2);
    await fixture.clock.advance(10000);
    expect(attempts).toBe(3);
    expect(fixture.engine.stateMachine.state).toBe('SYNCED');
  });

  it('coalesce edições durante o backoff sem encurtar o timer e publica o snapshot mais recente', async () => {
    const fixture = engineFixture({
      minIntervalMs: 5500,
      retryPolicy: new RetryPolicy({ randomFn: () => 0 }),
    });
    fixture.provider.publishImpl = async () => {
      throw new NetworkError('offline');
    };
    await start(fixture, 'v1');
    await fixture.clock.advance(1500);
    expect(fixture.provider.publishes).toHaveLength(1);

    await fixture.clock.advance(2000);
    fixture.engine.handleDocumentChange(document.uri, 'v2', 2);
    await fixture.clock.advance(3499);
    expect(fixture.provider.publishes).toHaveLength(1);

    fixture.provider.publishImpl = null;
    await fixture.clock.advance(1);
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishes[1]?.content).toBe('v2');
  });

  it('reconcilia TimeoutError e evita POST duplicado se o remoto já recebeu o snapshot', async () => {
    const fixture = engineFixture({
      minIntervalMs: 5500,
      retryPolicy: new RetryPolicy({ randomFn: () => 0 }),
    });
    fixture.provider.publishImpl = async () => {
      fixture.provider.remoteBody = 'possibly published';
      throw new TimeoutError('timeout');
    };
    await start(fixture, 'possibly published');
    await fixture.clock.advance(1500);
    expect(fixture.engine.stateMachine.state).toBe('OFFLINE');

    fixture.provider.remoteLastModified = 18;
    await fixture.clock.advance(5500);
    expect(fixture.provider.reads).toHaveLength(2);
    expect(fixture.provider.reads[1]?.options?.lastModified).toBe(0);
    expect(fixture.provider.publishes).toHaveLength(1);
    expect(fixture.engine.session?.lastModified).toBe(18);
    expect(fixture.engine.session?.lastSyncedHash).toBe(
      createDocumentSnapshot({
        documentUri: document.uri,
        content: 'possibly published',
        version: 1,
        capturedAt: 0,
      }).sha256,
    );
    expect(fixture.engine.stateMachine.state).toBe('SYNCED');
  });

  it('reconcilia lastModified remoto antes de repetir POST após TimeoutError', async () => {
    const fixture = engineFixture({
      minIntervalMs: 5500,
      retryPolicy: new RetryPolicy({ randomFn: () => 0 }),
    });
    fixture.provider.publishImpl = async () => {
      throw new TimeoutError('timeout');
    };
    await start(fixture, 'retry after timeout');
    await fixture.clock.advance(1500);
    fixture.provider.remoteBody = 'other remote content';
    fixture.provider.remoteLastModified = 42;
    fixture.provider.publishImpl = null;

    await fixture.clock.advance(10000);
    expect(fixture.provider.publishes).toHaveLength(2);
    expect(fixture.provider.publishLastModified[1]).toBe(42);
    expect(fixture.provider.publishes[1]?.at).toBe(7000);
  });

  it('suspende em RATE_LIMITED sem retry em loop', async () => {
    const fixture = engineFixture();
    await start(fixture, 'limited');
    const { RateLimitedError } = await import('../../src/domain/errors');
    fixture.provider.publishImpl = async () => {
      throw new RateLimitedError('limited');
    };
    await fixture.clock.advance(1500);
    expect(fixture.engine.stateMachine.state).toBe('RATE_LIMITED');
    await fixture.clock.advance(500000);
    expect(fixture.provider.publishes).toHaveLength(1);
  });

  it('PrivacyGuard bloqueia documento antes de chamar provider', async () => {
    const fixture = engineFixture({ privacyGuard: new PrivacyGuardService() });
    await expect(
      fixture.engine.start({
        target,
        document: { uri: 'file:///workspace/.env', languageId: 'dotenv' },
        initialContent: 'plain',
        initialVersion: 1,
      }),
    ).rejects.toThrow();
    expect(fixture.engine.stateMachine.state).toBe('BLOCKED');
    expect(fixture.provider.reads).toHaveLength(0);
    expect(fixture.provider.publishes).toHaveLength(0);
  });

  it('bloqueia conteúdo com segredo antes de ler o destino', async () => {
    const fixture = engineFixture({ privacyGuard: new PrivacyGuardService() });
    const secret = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789';
    await expect(
      fixture.engine.start({
        target,
        document,
        initialContent: `const token = '${secret}';`,
        initialVersion: 1,
      }),
    ).rejects.toThrow();
    expect(fixture.engine.stateMachine.state).toBe('BLOCKED');
    expect(fixture.provider.reads).toHaveLength(0);
    expect(fixture.logger.entries.join(' ')).not.toContain(secret);
  });

  it('não permite que resposta atrasada de sessão parada altere a nova sessão', async () => {
    const fixture = engineFixture();
    const pendingReads: Array<{
      resolve: (result: ReadResult) => void;
      signal?: AbortSignal;
    }> = [];
    fixture.provider.read = async (_readTarget, options) =>
      new Promise((resolve) => pendingReads.push({ resolve, signal: options?.signal }));
    const oldStart = start(fixture, 'old');
    await expect(start(fixture, 'reentrant')).rejects.toThrow(/estado STARTING/);
    fixture.engine.stop();
    expect(pendingReads[0]?.signal?.aborted).toBe(true);
    const newStart = start(fixture, 'new');
    pendingReads[0]?.resolve({
      changed: true,
      body: '',
      lastModified: 1,
      status: 200,
      latencyMs: 0,
    });
    await microtasks();
    expect(fixture.engine.session?.id).toBe('session-2');
    pendingReads[1]?.resolve({
      changed: true,
      body: '',
      lastModified: 2,
      status: 200,
      latencyMs: 0,
    });
    const [cancelled] = await Promise.all([oldStart, newStart]);
    expect(cancelled.status).toBe('cancelled');
    expect(fixture.engine.session?.id).toBe('session-2');
    expect(fixture.engine.stateMachine.state).toBe('CONNECTED');
  });
});
