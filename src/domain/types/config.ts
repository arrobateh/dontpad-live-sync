export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

export const MIN_SYNC_INTERVAL_MS = 5500;
export const DEFAULT_SYNC_INTERVAL_MS = 10000;
export const MIN_DEBOUNCE_MS = 200;
export const DEFAULT_DEBOUNCE_MS = 1500;
export const MIN_MAX_WAIT_MS = 5500;
export const DEFAULT_MAX_WAIT_MS = 15000;
export const MIN_REQUEST_TIMEOUT_MS = 1000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 10000;
export const MAX_REQUEST_TIMEOUT_MS = 30000;
export const MIN_DOCUMENT_SIZE_KB = 1;
export const MAX_DOCUMENT_SIZE_KB = 64;
export const DEFAULT_MAX_DOCUMENT_SIZE_KB = 64;

export interface ExtensionConfig {
  readonly provider: string;
  readonly targetBaseUrl: string;
  readonly targetPath: string;
  readonly syncIntervalMs: number;
  readonly debounceMs: number;
  readonly maxWaitMs: number;
  readonly requestTimeoutMs: number;
  readonly maxDocumentSizeKB: number;
  readonly secretDetection: boolean;
  readonly logLevel: LogLevel;
}
