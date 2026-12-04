import {
  DEFAULT_DONTPAD_BASE_URL,
  DEFAULT_LIVEPAD_BASE_URL,
  DONTPAD_ALLOWED_BASE_URLS,
  composeAndValidateCustomHttpsTarget,
} from './target';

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
  readonly provider: 'livepad' | 'dontpad';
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

const DEFAULT_EXTENSION_CONFIG: ExtensionConfig = {
  provider: 'livepad',
  targetBaseUrl: DEFAULT_LIVEPAD_BASE_URL,
  targetPath: '',
  syncIntervalMs: DEFAULT_SYNC_INTERVAL_MS,
  debounceMs: DEFAULT_DEBOUNCE_MS,
  maxWaitMs: DEFAULT_MAX_WAIT_MS,
  requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  maxDocumentSizeKB: DEFAULT_MAX_DOCUMENT_SIZE_KB,
  secretDetection: true,
  logLevel: 'info',
};

function finiteNumberOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Normaliza valores externos de configuração para limites seguros em runtime. */
export function clampExtensionConfig(raw: Partial<ExtensionConfig>): ExtensionConfig {
  const provider: ExtensionConfig['provider'] = raw.provider === 'dontpad' ? 'dontpad' : 'livepad';
  let targetBaseUrl = provider === 'dontpad' ? DEFAULT_DONTPAD_BASE_URL : DEFAULT_LIVEPAD_BASE_URL;
  if (provider === 'dontpad') {
    if (
      DONTPAD_ALLOWED_BASE_URLS.includes(
        raw.targetBaseUrl as (typeof DONTPAD_ALLOWED_BASE_URLS)[number],
      )
    ) {
      targetBaseUrl = raw.targetBaseUrl as string;
    }
  } else if (typeof raw.targetBaseUrl === 'string') {
    try {
      targetBaseUrl = composeAndValidateCustomHttpsTarget(
        { baseUrl: raw.targetBaseUrl, pagePath: 'config-validation' },
        'livepad',
      ).baseUrl;
    } catch {
      targetBaseUrl = DEFAULT_LIVEPAD_BASE_URL;
    }
  }
  const logLevel: LogLevel = ['error', 'warn', 'info', 'debug'].includes(raw.logLevel ?? '')
    ? (raw.logLevel as LogLevel)
    : DEFAULT_EXTENSION_CONFIG.logLevel;

  return {
    provider,
    targetBaseUrl,
    targetPath: typeof raw.targetPath === 'string' ? raw.targetPath : '',
    syncIntervalMs: Math.max(
      MIN_SYNC_INTERVAL_MS,
      finiteNumberOr(raw.syncIntervalMs, DEFAULT_SYNC_INTERVAL_MS),
    ),
    debounceMs: Math.max(MIN_DEBOUNCE_MS, finiteNumberOr(raw.debounceMs, DEFAULT_DEBOUNCE_MS)),
    maxWaitMs: Math.max(MIN_MAX_WAIT_MS, finiteNumberOr(raw.maxWaitMs, DEFAULT_MAX_WAIT_MS)),
    requestTimeoutMs: Math.min(
      MAX_REQUEST_TIMEOUT_MS,
      Math.max(
        MIN_REQUEST_TIMEOUT_MS,
        finiteNumberOr(raw.requestTimeoutMs, DEFAULT_REQUEST_TIMEOUT_MS),
      ),
    ),
    maxDocumentSizeKB: Math.min(
      MAX_DOCUMENT_SIZE_KB,
      Math.max(
        MIN_DOCUMENT_SIZE_KB,
        finiteNumberOr(raw.maxDocumentSizeKB, DEFAULT_MAX_DOCUMENT_SIZE_KB),
      ),
    ),
    secretDetection:
      typeof raw.secretDetection === 'boolean'
        ? raw.secretDetection
        : DEFAULT_EXTENSION_CONFIG.secretDetection,
    logLevel,
  };
}
