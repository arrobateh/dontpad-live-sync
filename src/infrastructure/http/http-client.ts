import {
  DontpadLiveSyncError,
  NetworkError,
  PayloadLimitError,
  TimeoutError,
  UnauthorizedEndpointError,
} from '../../domain/errors';
import { EXTENSION_VERSION } from '../../domain/version';
import type { Clock } from '../../ports/clock';
import { systemClock } from '../../ports/clock';

export const DEFAULT_HTTP_TIMEOUT_MS = 10000;
export const MAX_HTTP_RESPONSE_BYTES = 262144;
export const DONT_PAD_USER_AGENT = `dontpad-live-sync/${EXTENSION_VERSION} (+https://github.com/arrobateh/dontpad-live-sync)`;

export interface HttpClientOptions {
  readonly fetchImpl?: typeof fetch;
  readonly clock?: Clock;
  readonly timeoutMs?: number;
}

export interface HttpRequestOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export interface HttpTextResponse {
  readonly status: number;
  readonly headers: Headers;
  readonly text: string;
}

/** Wrapper HTTP pequeno, com timeout cancelável e redirecionamentos sempre bloqueados. */
export class HttpClient {
  private readonly fetchImpl: typeof fetch;
  private readonly clock: Clock;
  private timeoutMs: number;

  constructor(options: HttpClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.clock = options.clock ?? systemClock;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;
  }

  now(): number {
    return this.clock.now();
  }

  setTimeoutMs(timeoutMs: number): void {
    this.timeoutMs = timeoutMs;
  }

  get(url: string, options: HttpRequestOptions = {}): Promise<Response> {
    return this.request(url, { method: 'GET' }, options, (response) => response);
  }

  getText(url: string, options: HttpRequestOptions = {}): Promise<HttpTextResponse> {
    return this.request(url, { method: 'GET' }, options, responseToText);
  }

  post(
    url: string,
    init: Omit<RequestInit, 'method' | 'signal' | 'redirect'>,
    options: HttpRequestOptions = {},
  ): Promise<Response> {
    return this.request(url, { ...init, method: 'POST' }, options, (response) => response);
  }

  postText(
    url: string,
    init: Omit<RequestInit, 'method' | 'signal' | 'redirect'>,
    options: HttpRequestOptions = {},
  ): Promise<HttpTextResponse> {
    return this.request(url, { ...init, method: 'POST' }, options, responseToText);
  }

  putText(
    url: string,
    init: Omit<RequestInit, 'method' | 'signal' | 'redirect'>,
    options: HttpRequestOptions = {},
  ): Promise<HttpTextResponse> {
    return this.request(url, { ...init, method: 'PUT' }, options, responseToText);
  }

  private async request<T>(
    url: string,
    init: RequestInit,
    options: HttpRequestOptions,
    consumeResponse: (response: Response) => Promise<T> | T,
  ): Promise<T> {
    if (options.signal?.aborted) throw createAbortError();

    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    let timedOut = false;
    let timer: ReturnType<Clock['setTimeout']> | null = null;
    let rejectAbort!: (error: Error) => void;
    const abortPromise = new Promise<never>((_resolve, reject) => {
      rejectAbort = reject;
    });
    const onExternalAbort = () => {
      controller.abort();
      rejectAbort(createAbortError());
    };
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    if (Number.isFinite(timeoutMs) && timeoutMs >= 0) {
      timer = this.clock.setTimeout(() => {
        timedOut = true;
        controller.abort();
        rejectAbort(new TimeoutError('A requisição excedeu o tempo limite.'));
      }, timeoutMs);
    }

    try {
      const headers = new Headers(init.headers);
      headers.set('User-Agent', DONT_PAD_USER_AGENT);
      let fetchPromise: Promise<Response>;
      try {
        fetchPromise = Promise.resolve(
          this.fetchImpl(url, {
            ...init,
            headers,
            redirect: 'error',
            signal: controller.signal,
          }),
        );
      } catch (error) {
        fetchPromise = Promise.reject(error);
      }
      // O abort pode vencer a corrida enquanto o fetch continua pendente e rejeita depois.
      void fetchPromise.catch(() => undefined);
      const responsePromise = fetchPromise.then(async (response) => {
        if (response.status >= 300 && response.status < 400) {
          throw new UnauthorizedEndpointError('Redirecionamentos HTTP não são permitidos.');
        }
        return consumeResponse(response);
      });
      return await Promise.race([responsePromise, abortPromise]);
    } catch (error) {
      if (options.signal?.aborted) throw createAbortError();
      if (timedOut)
        throw new TimeoutError('A requisição excedeu o tempo limite.', { cause: error });
      if (error instanceof DontpadLiveSyncError) throw error;
      if (error instanceof UnauthorizedEndpointError || error instanceof TimeoutError) throw error;
      if (isAbortError(error)) throw createAbortError();
      if (isRedirectError(error)) {
        throw new UnauthorizedEndpointError('Redirecionamentos HTTP não são permitidos.', {
          cause: error,
        });
      }
      throw new NetworkError('Falha de rede ao comunicar com o endpoint autorizado.', {
        cause: error,
      });
    } finally {
      if (timer !== null) this.clock.clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function responseToText(response: Response): Promise<HttpTextResponse> {
  const text = await readBoundedText(response, MAX_HTTP_RESPONSE_BYTES);
  return { status: response.status, headers: response.headers, text };
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new PayloadLimitError('A resposta HTTP excede o limite permitido.', maxBytes);
    }
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        throw new PayloadLimitError('A resposta HTTP excede o limite permitido.', maxBytes);
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

function createAbortError(): Error {
  return new DOMException('A operação foi cancelada.', 'AbortError');
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function isRedirectError(error: unknown): boolean {
  const visited = new WeakSet<object>();
  let current: unknown = error;
  while (typeof current === 'object' && current !== null && !visited.has(current)) {
    visited.add(current);
    if (current instanceof Error && /redirect/i.test(current.message)) return true;
    if (
      'message' in current &&
      /redirect/i.test(String((current as { message: unknown }).message))
    ) {
      return true;
    }
    if ('code' in current && /redirect/i.test(String((current as { code: unknown }).code))) {
      return true;
    }
    current = 'cause' in current ? (current as { cause: unknown }).cause : undefined;
  }
  return false;
}
