import type { DocumentSnapshot, SyncState } from '../../domain/types/sync';
import type { Clock, TimerHandle } from '../../ports/clock';
import { systemClock } from '../../ports/clock';

export interface SyncSchedulerOptions {
  readonly debounceMs?: number;
  readonly minIntervalMs?: number;
  readonly maxWaitMs?: number;
  readonly clock?: Clock;
  readonly getLastFlushAt?: () => number;
  readonly onFlushStart?: (timestamp: number) => void;
  readonly onFlush: (snapshot: DocumentSnapshot) => Promise<void> | void;
}

const SUSPENDED_STATES = new Set<SyncState>([
  'PAUSED',
  'BLOCKED',
  'RATE_LIMITED',
  'STOPPING',
  'IDLE',
]);

export class SyncScheduler {
  private readonly clock: Clock;
  private debounceMs: number;
  private minIntervalMs: number;
  private maxWaitMs: number;
  private readonly getLastFlushAt: () => number;
  private readonly onFlushStart: (timestamp: number) => void;
  private readonly onFlush: SyncSchedulerOptions['onFlush'];
  private pending: DocumentSnapshot | null = null;
  private debounceTimer: TimerHandle | null = null;
  private maxWaitTimer: TimerHandle | null = null;
  private intervalTimer: TimerHandle | null = null;
  private firstPendingAt: number | null = null;
  private lastFlushAt = Number.NEGATIVE_INFINITY;
  private state: SyncState = 'CONNECTED';
  private inFlight = false;
  private disposed = false;

  constructor(options: SyncSchedulerOptions) {
    this.clock = options.clock ?? systemClock;
    this.debounceMs = options.debounceMs ?? 1500;
    this.minIntervalMs = Math.max(5500, options.minIntervalMs ?? 10000);
    this.maxWaitMs = options.maxWaitMs ?? 15000;
    this.getLastFlushAt = options.getLastFlushAt ?? (() => this.lastFlushAt);
    this.onFlushStart = options.onFlushStart ?? ((timestamp) => (this.lastFlushAt = timestamp));
    this.onFlush = options.onFlush;
  }

  schedule(snapshot: DocumentSnapshot): void {
    if (this.disposed) return;
    this.pending = snapshot;
    if (this.firstPendingAt === null) {
      this.firstPendingAt = this.clock.now();
      this.armMaxWait();
    }
    this.armDebounce();
  }

  triggerNow(): void {
    if (this.disposed || !this.pending) return;
    this.clearTimer('debounce');
    this.requestFlush();
  }

  setState(state: SyncState): void {
    this.state = state;
    if (SUSPENDED_STATES.has(state)) {
      this.clearAllTimers();
    } else if (this.pending) {
      this.armMaxWait();
      this.armDebounce();
    }
  }

  updateOptions(options: { debounceMs: number; minIntervalMs: number; maxWaitMs: number }): void {
    this.debounceMs = options.debounceMs;
    this.minIntervalMs = Math.max(5500, options.minIntervalMs);
    this.maxWaitMs = options.maxWaitMs;
    if (this.pending && !SUSPENDED_STATES.has(this.state)) {
      this.armMaxWait();
      this.armDebounce();
    }
  }

  cancel(): void {
    this.pending = null;
    this.firstPendingAt = null;
    this.clearAllTimers();
  }

  dispose(): void {
    this.cancel();
    this.disposed = true;
  }

  private armMaxWait(): void {
    if (this.firstPendingAt === null || SUSPENDED_STATES.has(this.state)) return;
    if (this.maxWaitTimer !== null) this.clock.clearTimeout(this.maxWaitTimer);
    const remaining = Math.max(0, this.firstPendingAt + this.maxWaitMs - this.clock.now());
    this.maxWaitTimer = this.clock.setTimeout(() => this.requestFlush(), remaining);
  }

  private armDebounce(): void {
    this.clearTimer('debounce');
    if (SUSPENDED_STATES.has(this.state)) return;
    this.debounceTimer = this.clock.setTimeout(() => this.requestFlush(), this.debounceMs);
  }

  private requestFlush(): void {
    if (this.disposed || !this.pending || SUSPENDED_STATES.has(this.state) || this.inFlight) return;
    const allowedAt = this.getLastFlushAt() + this.minIntervalMs;
    const wait = Math.max(0, allowedAt - this.clock.now());
    if (wait > 0) {
      this.clearTimer('interval');
      this.intervalTimer = this.clock.setTimeout(() => this.flush(), wait);
      return;
    }
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.disposed || !this.pending || SUSPENDED_STATES.has(this.state) || this.inFlight) return;
    this.clearAllTimers();
    const snapshot = this.pending;
    this.pending = null;
    this.firstPendingAt = null;
    this.inFlight = true;
    const flushStartedAt = this.clock.now();
    this.lastFlushAt = flushStartedAt;
    this.onFlushStart(flushStartedAt);
    try {
      await this.onFlush(snapshot);
    } finally {
      this.inFlight = false;
      if (this.pending && !this.disposed && !SUSPENDED_STATES.has(this.state)) {
        this.firstPendingAt = this.clock.now();
        this.armMaxWait();
        this.armDebounce();
      }
    }
  }

  private clearTimer(kind: 'debounce' | 'maxWait' | 'interval'): void {
    const property = `${kind}Timer` as const;
    const timer = this[property];
    if (timer !== null) this.clock.clearTimeout(timer);
    this[property] = null;
  }

  private clearAllTimers(): void {
    this.clearTimer('debounce');
    this.clearTimer('maxWait');
    this.clearTimer('interval');
  }
}
