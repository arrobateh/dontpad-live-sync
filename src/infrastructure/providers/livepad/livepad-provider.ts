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
  composeAndValidateCustomHttpsTarget,
  LIVEPAD_ENDPOINT_PRESETS,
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
import type { HttpTextResponse } from '../../http/http-client';

export const LIVEPAD_MAX_PAYLOAD_BYTES = 65536;

export class LivepadHttpStatusError extends DontpadLiveSyncError {
  readonly statusCode: number;

  constructor(statusCode: number) {
    super(`O endpoint LivePad respondeu com erro transitório HTTP ${statusCode}.`, 'http_status');
    this.statusCode = statusCode;
  }
}

export interface LivePadProviderOptions {
  readonly httpClient?: HttpClient;
  readonly getWriteToken: (targetKey: string) => Promise<string | undefined>;
  readonly saveWriteToken: (targetKey: string, token: string) => Promise<void>;
}

export class LivePadProvider implements PublishingProvider {
  readonly id = 'livepad';
  private readonly httpClient: HttpClient;
  private readonly getWriteToken: (targetKey: string) => Promise<string | undefined>;
  private readonly saveWriteToken: (targetKey: string, token: string) => Promise<void>;

  constructor(options: LivePadProviderOptions) {
    this.httpClient = options.httpClient ?? new HttpClient();
    this.getWriteToken = options.getWriteToken;
    this.saveWriteToken = options.saveWriteToken;
  }

  getEndpointPresets() {
    return LIVEPAD_ENDPOINT_PRESETS;
  }

  validateTarget(input: TargetInput): ValidatedTarget {
    return composeAndValidateCustomHttpsTarget(input, this.id);
  }

  getCapabilities(): ProviderCapabilities {
    return {
      id: this.id,
      supportsRemoteRead: true,
      supportsVerify: true,
      supportsForcePublish: true,
      maxContentBytes: LIVEPAD_MAX_PAYLOAD_BYTES,
      minSyncIntervalMs: 5500,
    };
  }

  async read(target: ValidatedTarget, options: ReadOptions = {}): Promise<ReadResult> {
    const validTarget = validateRequestTarget(target);
    const startedAt = this.httpClient.now();
    const response = await this.httpClient.getText(
      `${validTarget.baseUrl}api/v1/pads/${validTarget.pagePath}`,
      { signal: options.signal },
    );
    this.assertStatus(response);

    let data: unknown;
    try {
      data = JSON.parse(response.text);
    } catch (error) {
      throw new DontpadLiveSyncError(
        'O endpoint LivePad retornou JSON inválido.',
        'invalid_response',
        {
          cause: error,
        },
      );
    }
    if (!isReadPayload(data)) {
      throw new DontpadLiveSyncError(
        'A resposta de leitura do LivePad tem formato inválido.',
        'invalid_response',
      );
    }
    return {
      body: data.content,
      lastModified: data.version,
      changed: true,
      status: response.status,
      latencyMs: Math.max(0, this.httpClient.now() - startedAt),
    };
  }

  async publish(
    target: ValidatedTarget,
    content: string,
    options: PublishOptions,
  ): Promise<PublishResult> {
    const validTarget = validateRequestTarget(target);
    if (!Number.isSafeInteger(options.lastModified) || options.lastModified < 0) {
      throw new InvalidTargetError('A versão esperada deve ser um inteiro seguro não negativo.');
    }
    const token = await this.getWriteToken(validTarget.canonicalUrl);
    const bytes = utf8Bytes(content);
    if (bytes > LIVEPAD_MAX_PAYLOAD_BYTES) {
      throw new PayloadLimitError(
        'O conteúdo excede o limite de publicação em bytes UTF-8.',
        LIVEPAD_MAX_PAYLOAD_BYTES,
      );
    }

    const startedAt = this.httpClient.now();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json;charset=UTF-8',
    };
    if (typeof token === 'string' && token.trim().length > 0) {
      headers.Authorization = `Bearer ${token}`;
    }
    const response = await this.httpClient.putText(
      `${validTarget.baseUrl}api/v1/pads/${validTarget.pagePath}`,
      {
        headers,
        body: JSON.stringify({
          content,
          languageId: options.languageId ?? '',
          expectedVersion: options.lastModified,
          force: Boolean(options.force),
        }),
      },
      { signal: options.signal, timeoutMs: options.timeoutMs },
    );

    if (response.status === 200 || response.status === 201) {
      let data: unknown;
      try {
        data = JSON.parse(response.text);
      } catch (error) {
        throw new DontpadLiveSyncError(
          'O endpoint LivePad retornou JSON inválido.',
          'invalid_response',
          {
            cause: error,
          },
        );
      }
      if (!isPublishPayload(data)) {
        throw new DontpadLiveSyncError(
          'A resposta de publicação do LivePad tem versão inválida.',
          'invalid_response',
        );
      }
      if (typeof data.writeToken === 'string' && data.writeToken.trim().length > 0) {
        await this.saveWriteToken(validTarget.canonicalUrl, data.writeToken);
      }
      return {
        lastModified: data.version,
        status: response.status,
        latencyMs: Math.max(0, this.httpClient.now() - startedAt),
        bytes,
      };
    }
    this.throwForStatus(response);
  }

  async verify(
    target: ValidatedTarget,
    expectedContent: string,
    options: VerifyOptions = {},
  ): Promise<VerifyResult> {
    const result = await this.read(target, { lastModified: 0, signal: options.signal });
    const normalizedExpected = normalizeLineEndings(expectedContent);
    const normalizedActual = normalizeLineEndings(result.body);
    return {
      matches: normalizedExpected === normalizedActual,
      expectedSha256: sha256(normalizedExpected),
      actualSha256: sha256(normalizedActual),
      bytes: utf8Bytes(normalizedExpected),
      status: result.status,
      latencyMs: result.latencyMs,
    };
  }

  private assertStatus(response: HttpTextResponse): void {
    if (response.status === 200) return;
    this.throwForStatus(response);
  }

  private throwForStatus(response: HttpTextResponse): never {
    const { status, headers } = response;
    if (status === 409) throw new ConflictError('O conteúdo remoto mudou desde a última leitura.');
    if (status === 401 || status === 403) {
      throw new UnauthorizedEndpointError(
        'Esta página já está em uso por outro professor ou o token de escrita é inválido. Escolha outro sufixo.',
      );
    }
    if (status === 503) {
      throw new UnauthorizedEndpointError('O endpoint LivePad recusou a requisição.');
    }
    if (status === 507) {
      throw new DontpadLiveSyncError(
        'O servidor atingiu o limite temporário de páginas armazenadas.',
        'storage_limit_reached',
      );
    }
    if (status === 413)
      throw new PayloadLimitError(
        'O endpoint LivePad recusou o conteúdo por exceder o limite.',
        LIVEPAD_MAX_PAYLOAD_BYTES,
      );
    if (status === 429) {
      throw new RateLimitedError(
        'O endpoint LivePad limitou temporariamente as requisições.',
        parseRetryAfter(headers.get('Retry-After'), this.httpClient.now()),
      );
    }
    if (status >= 500 && status <= 599) throw new LivepadHttpStatusError(status);
    throw new DontpadLiveSyncError(
      `Resposta HTTP inesperada do endpoint LivePad (${status}).`,
      'unexpected_http_response',
    );
  }
}

function isReadPayload(value: unknown): value is { content: string; version: number } {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return typeof data.content === 'string' && isVersion(data.version);
}

function isPublishPayload(
  value: unknown,
): value is { version: number; updatedAt?: unknown; writeToken?: unknown } {
  if (typeof value !== 'object' || value === null) return false;
  return isVersion((value as Record<string, unknown>).version);
}

function isVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validateRequestTarget(target: ValidatedTarget): ValidatedTarget {
  if (!target || target.providerId !== 'livepad') {
    throw new InvalidTargetError('O destino não pertence ao provedor LivePad.');
  }
  return composeAndValidateCustomHttpsTarget(
    { baseUrl: target.baseUrl, pagePath: target.pagePath },
    'livepad',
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

function parseRetryAfter(value: string | null, now: number): number | null {
  if (value === null || value.trim() === '') return null;
  const trimmed = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const milliseconds = Number(trimmed) * 1000;
    return Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : null;
  }
  const date = Date.parse(trimmed);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}
