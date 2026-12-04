import { describe, expect, it } from 'vitest';

import {
  clampExtensionConfig,
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_MAX_WAIT_MS,
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_SYNC_INTERVAL_MS,
} from '../../src/domain/types/config';
import { DEFAULT_DONTPAD_BASE_URL, DEFAULT_LIVEPAD_BASE_URL } from '../../src/domain/types/target';

describe('clampExtensionConfig', () => {
  it('aplica limites inferiores a intervalos e debounce', () => {
    const config = clampExtensionConfig({
      syncIntervalMs: 1,
      debounceMs: 0,
      maxWaitMs: -1,
    });

    expect(config.syncIntervalMs).toBe(5500);
    expect(config.debounceMs).toBe(200);
    expect(config.maxWaitMs).toBe(5500);
  });

  it('limita timeout e tamanho do documento nos dois sentidos', () => {
    expect(clampExtensionConfig({ requestTimeoutMs: 0 }).requestTimeoutMs).toBe(1000);
    expect(clampExtensionConfig({ requestTimeoutMs: 40000 }).requestTimeoutMs).toBe(30000);
    expect(clampExtensionConfig({ maxDocumentSizeKB: 0 }).maxDocumentSizeKB).toBe(1);
    expect(clampExtensionConfig({ maxDocumentSizeKB: 100 }).maxDocumentSizeKB).toBe(64);
  });

  it('usa valores padrão para configuração incompleta ou inválida', () => {
    const config = clampExtensionConfig({
      syncIntervalMs: Number.NaN,
      debounceMs: Number.POSITIVE_INFINITY,
      requestTimeoutMs: Number.NaN,
      provider: 'dontpad',
      targetBaseUrl: 'https://example.com/',
    });

    expect(config.syncIntervalMs).toBe(DEFAULT_SYNC_INTERVAL_MS);
    expect(config.debounceMs).toBe(DEFAULT_DEBOUNCE_MS);
    expect(config.maxWaitMs).toBe(DEFAULT_MAX_WAIT_MS);
    expect(config.requestTimeoutMs).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
    expect(config.targetBaseUrl).toBe(DEFAULT_DONTPAD_BASE_URL);
  });

  it('usa LivePad como padrão e aceita apenas origens HTTPS públicas para LivePad', () => {
    expect(clampExtensionConfig({}).targetBaseUrl).toBe(DEFAULT_LIVEPAD_BASE_URL);
    expect(
      clampExtensionConfig({
        provider: 'livepad',
        targetBaseUrl: 'https://pads.example.org/',
      }).targetBaseUrl,
    ).toBe('https://pads.example.org/');
    expect(
      clampExtensionConfig({
        provider: 'livepad',
        targetBaseUrl: 'http://pads.example.org/',
      }).targetBaseUrl,
    ).toBe(DEFAULT_LIVEPAD_BASE_URL);
  });

  it('preserva uma base da allowlist e valores dentro dos limites', () => {
    const config = clampExtensionConfig({
      provider: 'dontpad',
      targetBaseUrl: 'https://www.dontpad.com/',
      syncIntervalMs: 8000,
      debounceMs: 500,
      maxWaitMs: 12000,
      requestTimeoutMs: 2500,
      maxDocumentSizeKB: 32,
      secretDetection: false,
      logLevel: 'debug',
    });

    expect(config).toMatchObject({
      targetBaseUrl: 'https://www.dontpad.com/',
      syncIntervalMs: 8000,
      debounceMs: 500,
      maxWaitMs: 12000,
      requestTimeoutMs: 2500,
      maxDocumentSizeKB: 32,
      secretDetection: false,
      logLevel: 'debug',
    });
  });
});
