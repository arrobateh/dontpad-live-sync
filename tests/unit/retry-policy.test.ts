import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  InvalidTargetError,
  NetworkError,
  RateLimitedError,
  SensitiveDocumentError,
  TimeoutError,
} from '../../src/domain/errors';
import { RetryPolicy } from '../../src/application/services/retry-policy';

describe('RetryPolicy', () => {
  it('suspende imediatamente erros que não devem ser repetidos', () => {
    const policy = new RetryPolicy();
    expect(policy.decide(new RateLimitedError('rate limit'), 1)).toEqual({
      shouldRetry: false,
      delayMs: 0,
      targetState: 'RATE_LIMITED',
    });
    expect(policy.decide(new ConflictError('conflict'), 1).targetState).toBe('CONFLICT');
    expect(policy.decide(new SensitiveDocumentError('sensitive'), 1).targetState).toBe('BLOCKED');
    expect(policy.decide(new InvalidTargetError('invalid'), 1).targetState).toBe('ERROR');
  });

  it('aplica backoff exponencial com jitter limitado e encerra após três tentativas', () => {
    const policy = new RetryPolicy({ randomFn: () => 1 });
    expect(policy.decide(new NetworkError('offline'), 1)).toEqual({
      shouldRetry: true,
      delayMs: 5000,
      targetState: 'OFFLINE',
    });
    expect(policy.decide(new NetworkError('offline'), 2).delayMs).toBe(10000);
    expect(policy.decide(new TimeoutError('timeout'), 3)).toEqual({
      shouldRetry: false,
      delayMs: 0,
      targetState: 'ERROR',
    });
  });

  it('reconhece falhas 5xx transitórias, mas não erros desconhecidos', () => {
    const policy = new RetryPolicy({ randomFn: () => 0.5, maxDelayMs: 6000 });
    expect(policy.decide({ statusCode: 503 }, 1)).toEqual({
      shouldRetry: true,
      delayMs: 2500,
      targetState: 'ERROR',
    });
    expect(policy.decide(new Error('unknown'), 1).shouldRetry).toBe(false);
  });
});
