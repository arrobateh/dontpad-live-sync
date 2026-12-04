import { createHash } from 'node:crypto';
import {
  ConflictError,
  DontpadLiveSyncError,
  InvalidTargetError,
  PayloadLimitError,
  RateLimitedError,
  UnauthorizedEndpointError,
} from '../../../domain/errors';
import {
  DONTPAD_ALLOWED_BASE_URLS,
  DONTPAD_ENDPOINT_PRESETS,
  composeAndValidateTarget,
} from '../../../domain/types/target';
import type { TargetInput, ValidatedTarget } from '../../../domain/types/target';
import type {
  ProviderCapabilities,
  PublishOptions,
  PublishResult,
  ReadOptions,
  ReadResult,
  VerifyOptions,
  VerifyResult,
} from '../../../domain/types/sync';
import type { PublishingProvider } from '../../../ports/publishing-provider';
import { HttpClient } from '../../http/http-client';

export const DONTPAD_API_BASE_URL = 'https://api.dontpad.com';
export const DONTPAD_MAX_PAYLOAD_BYTES = 65536;

export class DontpadHttpStatusError extends DontpadLiveSyncError {
  readonly statusCode: number;

  constructor(statusCode: number) {
    super(`O endpoint Dontpad respondeu com erro transitório HTTP ${statusCode}.`, 'http_status');
    this.statusCode = statusCode;
  }
}

export interface DontpadProviderOptions {
  readonly httpClient?: HttpClient;
}

export class DontpadProvider implements PublishingProvider {
  readonly id = 'dontpad';
  private readonly httpClient: HttpClient;

  constructor(options: DontpadProviderOptions | HttpClient = {}) {
    this.httpClient =
      options instanceof HttpClient ? options : (options.httpClient ?? new HttpClient());
  }

  getEndpointPresets() {
    return DONTPAD_ENDPOINT_PRESETS;
  }

  validateTarget(input: TargetInput): ValidatedTarget {
    return composeAndValidateTarget(input, DONTPAD_ALLOWED_BASE_URLS, 'dontpad');
  }

  getCapabilities(): ProviderCapabilities {
    return {
      id: this.id,
      supportsRemoteRead: true,
      supportsVerify: true,
      supportsForcePublish: true,
      maxContentBytes: DONTPAD_MAX_PAYLOAD_BYTES,
      minSyncIntervalMs: 5500,
    };
  }

  async read(target: ValidatedTarget, options: ReadOptions = {}): Promise<ReadResult> {
    const startedAt = this.httpClient.now();
    const lastModified = options.lastModified ?? 0;
    const query = new URLSearchParams({ lastModified: String(lastModified) });
    const url = `${DONTPAD_API_BASE_URL}/${target.pagePath}.body.json?${query.toString()}`;
    const response = await this.httpClient.get(url, { signal: options.signal });
    await this.assertReadStatus(response);

    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      throw new DontpadLiveSyncError(
        'O endpoint Dontpad retornou JSON inválido.',
        'invalid_response',
        {
          cause: error,
        },
      );
    }
    if (!isReadPayload(data)) {
      throw new DontpadLiveSyncError(
        'A resposta de leitura do Dontpad tem formato inválido.',
        'invalid_response',
      );
    }
    return {
      changed: data.changed,
      body: data.body ?? '',
      lastModified: data.lastModified,
      status: response.status,
      latencyMs: Math.max(0, this.httpClient.now() - startedAt),
    };
  }

  async publish(
    target: ValidatedTarget,
    content: string,
    options: PublishOptions,
  ): Promise<PublishResult> {
    const params = new URLSearchParams({
      text: content,
      lastModified: String(options.lastModified),
      force: String(options.force),
    });
    const encodedBody = params.toString();
    const rawBytes = utf8Bytes(content);
    const encodedBytes = utf8Bytes(encodedBody);
    const maxBytes = Math.min(
      DONTPAD_MAX_PAYLOAD_BYTES,
      options.maxBytes ?? DONTPAD_MAX_PAYLOAD_BYTES,
    );
    if (rawBytes > maxBytes || encodedBytes > maxBytes) {
      throw new PayloadLimitError(
        'O conteúdo excede o limite de publicação em bytes UTF-8.',
        maxBytes,
      );
    }

    const startedAt = this.httpClient.now();
    const response = await this.httpClient.post(
      `${DONTPAD_API_BASE_URL}/${target.pagePath}`,
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: params,
      },
      { signal: options.signal, timeoutMs: options.timeoutMs },
    );

    if (response.status === 200) {
      let lastModified: unknown;
      try {
        lastModified = await response.json();
      } catch (error) {
        throw new DontpadLiveSyncError(
          'O endpoint Dontpad retornou um timestamp inválido.',
          'invalid_response',
          {
            cause: error,
          },
        );
      }
      if (typeof lastModified !== 'number' || !Number.isFinite(lastModified)) {
        throw new DontpadLiveSyncError(
          'O endpoint Dontpad retornou um timestamp inválido.',
          'invalid_response',
        );
      }
      return {
        lastModified,
        status: response.status,
        latencyMs: Math.max(0, this.httpClient.now() - startedAt),
        bytes: rawBytes,
      };
    }

    if (response.status === 429) throw createRateLimitedError(response, this.httpClient.now());
    if (response.status === 400) {
      const responseBody = await safeText(response);
      if (responseBody.includes('update-timestamp-mismatch')) {
        throw new ConflictError('O conteúdo remoto mudou desde a última leitura.');
      }
      if (responseBody.includes('nesting-limit-reached')) {
        throw new InvalidTargetError('O destino Dontpad excede o limite de aninhamento.');
      }
    }
    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedEndpointError('O endpoint Dontpad recusou a requisição.');
    }
    if (response.status >= 500 && response.status <= 599) {
      throw new DontpadHttpStatusError(response.status);
    }
    throw new DontpadLiveSyncError(
      `Resposta HTTP inesperada do endpoint Dontpad (${response.status}).`,
      'unexpected_http_response',
    );
  }

  async verify(
    target: ValidatedTarget,
    expectedContent: string,
    options: VerifyOptions = {},
  ): Promise<VerifyResult> {
    const readResult = await this.read(target, { lastModified: 0, signal: options.signal });
    const normalizedExpected = normalizeLineEndings(expectedContent);
    const normalizedActual = normalizeLineEndings(readResult.body);
    const expectedSha256 = sha256(normalizedExpected);
    const actualSha256 = sha256(normalizedActual);
    return {
      matches: normalizedExpected === normalizedActual,
      expectedSha256,
      actualSha256,
      bytes: utf8Bytes(normalizedExpected),
      status: readResult.status,
      latencyMs: readResult.latencyMs,
    };
  }

  private async assertReadStatus(response: Response): Promise<void> {
    if (response.status >= 200 && response.status < 300) return;
    if (response.status === 429) throw createRateLimitedError(response, this.httpClient.now());
    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedEndpointError('O endpoint Dontpad recusou a leitura.');
    }
    if (response.status >= 500 && response.status <= 599) {
      throw new DontpadHttpStatusError(response.status);
    }
    throw new DontpadLiveSyncError(
      `Resposta HTTP inesperada do endpoint Dontpad (${response.status}).`,
      'unexpected_http_response',
    );
  }
}

function isReadPayload(value: unknown): value is {
  changed: boolean;
  body: string | null;
  lastModified: number;
} {
  if (typeof value !== 'object' || value === null) return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.changed === 'boolean' &&
    (typeof payload.body === 'string' || payload.body === null) &&
    typeof payload.lastModified === 'number' &&
    Number.isFinite(payload.lastModified)
  );
}

function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function normalizeLineEndings(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function createRateLimitedError(response: Response, now: number): RateLimitedError {
  return new RateLimitedError(
    'O endpoint Dontpad limitou temporariamente as requisições.',
    parseRetryAfter(response.headers.get('Retry-After'), now),
  );
}

function parseRetryAfter(value: string | null, now: number): number | null {
  if (value === null || value.trim() === '') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}

async function safeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}
