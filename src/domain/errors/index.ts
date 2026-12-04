export type DontpadLiveSyncErrorCode =
  | 'invalid_target'
  | 'unauthorized_endpoint'
  | 'rate_limited'
  | 'conflict'
  | 'payload_limit'
  | 'sensitive_document'
  | 'network'
  | 'timeout'
  | 'storage_limit_reached';

export interface DontpadLiveSyncErrorOptions {
  readonly cause?: unknown;
}

/** Erro base tipado da extensão. */
export class DontpadLiveSyncError extends Error {
  readonly code: string;

  constructor(
    message: string,
    code: string = 'dontpad_live_sync_error',
    options?: DontpadLiveSyncErrorOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

export class InvalidTargetError extends DontpadLiveSyncError {
  constructor(message: string, options?: DontpadLiveSyncErrorOptions) {
    super(message, 'invalid_target', options);
  }
}

export class UnauthorizedEndpointError extends DontpadLiveSyncError {
  constructor(message: string, options?: DontpadLiveSyncErrorOptions) {
    super(message, 'unauthorized_endpoint', options);
  }
}

export class RateLimitedError extends DontpadLiveSyncError {
  readonly retryAfterMs: number | null;

  constructor(
    message: string,
    retryAfterMs: number | null = null,
    options?: DontpadLiveSyncErrorOptions,
  ) {
    super(message, 'rate_limited', options);
    this.retryAfterMs = retryAfterMs;
  }
}

export class ConflictError extends DontpadLiveSyncError {
  constructor(message: string, options?: DontpadLiveSyncErrorOptions) {
    super(message, 'conflict', options);
  }
}

export class PayloadLimitError extends DontpadLiveSyncError {
  readonly maxBytes: number | null;

  constructor(
    message: string,
    maxBytes: number | null = null,
    options?: DontpadLiveSyncErrorOptions,
  ) {
    super(message, 'payload_limit', options);
    this.maxBytes = maxBytes;
  }
}

export class SensitiveDocumentError extends DontpadLiveSyncError {
  constructor(message: string, options?: DontpadLiveSyncErrorOptions) {
    super(message, 'sensitive_document', options);
  }
}

export class NetworkError extends DontpadLiveSyncError {
  constructor(message: string, options?: DontpadLiveSyncErrorOptions) {
    super(message, 'network', options);
  }
}

export class TimeoutError extends DontpadLiveSyncError {
  constructor(message: string, options?: DontpadLiveSyncErrorOptions) {
    super(message, 'timeout', options);
  }
}
