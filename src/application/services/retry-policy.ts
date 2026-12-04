import {
  ConflictError,
  InvalidTargetError,
  NetworkError,
  PayloadLimitError,
  RateLimitedError,
  SensitiveDocumentError,
  TimeoutError,
  UnauthorizedEndpointError,
} from '../../domain/errors';
import type { SyncState } from '../../domain/types/sync';

export interface RetryDecision {
  readonly shouldRetry: boolean;
  readonly delayMs: number;
  readonly targetState: SyncState;
}

export interface RetryPolicyOptions {
  readonly maxRetries?: number;
  readonly initialDelayMs?: number;
  readonly maxDelayMs?: number;
  readonly minDelayMs?: number;
  readonly randomFn?: () => number;
}

export class RetryPolicy {
  private readonly maxRetries: number;
  private readonly initialDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly minDelayMs: number;
  private readonly randomFn: () => number;

  constructor(options: RetryPolicyOptions = {}) {
    this.maxRetries = options.maxRetries ?? 3;
    this.initialDelayMs = options.initialDelayMs ?? 5000;
    this.minDelayMs = Math.max(5500, options.minDelayMs ?? 5500);
    this.maxDelayMs = Math.max(this.minDelayMs, options.maxDelayMs ?? 120000);
    this.randomFn = options.randomFn ?? Math.random;
  }

  decide(error: unknown, attempt: number): RetryDecision {
    if (error instanceof RateLimitedError)
      return { shouldRetry: false, delayMs: 0, targetState: 'RATE_LIMITED' };
    if (error instanceof ConflictError)
      return { shouldRetry: false, delayMs: 0, targetState: 'CONFLICT' };
    if (error instanceof SensitiveDocumentError)
      return { shouldRetry: false, delayMs: 0, targetState: 'BLOCKED' };
    if (
      error instanceof InvalidTargetError ||
      error instanceof UnauthorizedEndpointError ||
      error instanceof PayloadLimitError
    ) {
      return { shouldRetry: false, delayMs: 0, targetState: 'ERROR' };
    }

    const statusCode = this.statusCode(error);
    const network = error instanceof NetworkError || error instanceof TimeoutError;
    const transientServer = statusCode !== null && statusCode >= 500;
    if (!network && !transientServer)
      return { shouldRetry: false, delayMs: 0, targetState: 'ERROR' };

    const shouldRetry = attempt < this.maxRetries;
    if (!shouldRetry) return { shouldRetry: false, delayMs: 0, targetState: 'ERROR' };
    const exponential = Math.min(
      this.maxDelayMs,
      this.initialDelayMs * 2 ** Math.max(0, attempt - 1),
    );
    const random = Math.min(1, Math.max(0, this.randomFn()));
    const equalJitter = Math.floor(exponential / 2 + (exponential / 2) * random);
    return {
      shouldRetry: true,
      delayMs: Math.min(this.maxDelayMs, Math.max(this.minDelayMs, equalJitter)),
      targetState: network ? 'OFFLINE' : 'ERROR',
    };
  }

  private statusCode(error: unknown): number | null {
    if (typeof error !== 'object' || error === null || !('statusCode' in error)) return null;
    const value = (error as { statusCode?: unknown }).statusCode;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
}
