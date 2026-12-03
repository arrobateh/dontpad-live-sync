import { describe, expect, it } from 'vitest';

import {
  ConflictError,
  DontpadLiveSyncError,
  InvalidTargetError,
  NetworkError,
  PayloadLimitError,
  RateLimitedError,
  SensitiveDocumentError,
  TimeoutError,
  UnauthorizedEndpointError,
} from '../../src/domain/errors';

describe('hierarquia de erros do domínio', () => {
  it('todas as especializações herdam de DontpadLiveSyncError e Error', () => {
    const errors = [
      new InvalidTargetError('alvo'),
      new UnauthorizedEndpointError('endpoint'),
      new RateLimitedError('limite'),
      new ConflictError('conflito'),
      new PayloadLimitError('payload'),
      new SensitiveDocumentError('segredo'),
      new NetworkError('rede'),
      new TimeoutError('timeout'),
    ];

    for (const error of errors) {
      expect(error).toBeInstanceOf(DontpadLiveSyncError);
      expect(error).toBeInstanceOf(Error);
    }
  });

  it('expõe códigos estáveis e nome da classe', () => {
    expect(new InvalidTargetError('x').code).toBe('invalid_target');
    expect(new UnauthorizedEndpointError('x').code).toBe('unauthorized_endpoint');
    expect(new RateLimitedError('x').code).toBe('rate_limited');
    expect(new ConflictError('x').code).toBe('conflict');
    expect(new PayloadLimitError('x').code).toBe('payload_limit');
    expect(new SensitiveDocumentError('x').code).toBe('sensitive_document');
    expect(new NetworkError('x').code).toBe('network');
    expect(new TimeoutError('x').code).toBe('timeout');
    expect(new InvalidTargetError('x').name).toBe('InvalidTargetError');
    expect(new DontpadLiveSyncError('x').code).toBe('dontpad_live_sync_error');
    expect(new DontpadLiveSyncError('x').name).toBe('DontpadLiveSyncError');
  });

  it('preserva mensagem e causa', () => {
    const cause = new Error('causa original');
    const error = new NetworkError('falha de rede', { cause });

    expect(error.message).toBe('falha de rede');
    expect(error.cause).toBe(cause);
  });

  it('carrega contexto tipado em RateLimitedError e PayloadLimitError', () => {
    const rateLimited = new RateLimitedError('429', 5500);
    expect(rateLimited.retryAfterMs).toBe(5500);
    expect(new RateLimitedError('429').retryAfterMs).toBeNull();

    const payload = new PayloadLimitError('grande', 65536);
    expect(payload.maxBytes).toBe(65536);
    expect(new PayloadLimitError('grande').maxBytes).toBeNull();
  });
});
