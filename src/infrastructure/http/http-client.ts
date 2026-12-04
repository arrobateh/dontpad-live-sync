import { NetworkError, TimeoutError, UnauthorizedEndpointError } from '../../domain/errors';
import type { Clock } from '../../ports/clock';
import { systemClock } from '../../ports/clock';

export const DEFAULT_HTTP_TIMEOUT_MS = 10000;
export const DONT_PAD_USER_AGENT =
  'dontpad-live-sync/0.0.4 (+https://github.com/dontpad-live-sync)';

export interface HttpClientOptions {
  readonly fetchImpl?: typeof fetch;
  readonly clock?: Clock;
  readonly timeoutMs?: number;
}

export interface HttpRequestOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

/** Wrapper HTTP pequeno, com timeout cancelável e redirecionamentos sempre bloqueados. */
export class HttpClient {
  private readonly fetchImpl: typeof fetch;
  private readonly clock: Clock;
  private readonly timeoutMs: number;

  constructor(options: HttpClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.clock = options.clock ?? systemClock;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;
  }

  now(): number {
    return this.clock.now();
  }

  get(url: string, options: HttpRequestOptions = {}): Promise<Response> {
    return this.request(url, { method: 'GET' }, options);
  }

  post(
    url: string,
    init: Omit<RequestInit, 'method' | 'signal' | 'redirect'>,
    options: HttpRequestOptions = {},
  ): Promise<Response> {
    return this.request(url, { ...init, method: 'POST' }, options);
  }

  private async request(
    url: string,
    init: RequestInit,
    options: HttpRequestOptions,
  ): Promise<Response> {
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
      const response = await Promise.race([
        this.fetchImpl(url, {
          ...init,
          headers,
          redirect: 'error',
          signal: controller.signal,
        }),
        abortPromise,
      ]);
      if (response.status >= 300 && response.status < 400) {
        throw new UnauthorizedEndpointError('Redirecionamentos HTTP não são permitidos.');
      }
      return response;
    } catch (error) {
      if (options.signal?.aborted) throw createAbortError();
      if (timedOut)
        throw new TimeoutError('A requisição excedeu o tempo limite.', { cause: error });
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

function createAbortError(): Error {
  return new DOMException('A operação foi cancelada.', 'AbortError');
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (/redirect/i.test(error.message)) return true;
  const cause = error.cause;
  return typeof cause === 'object' && cause !== null && 'code' in cause
    ? /redirect/i.test(String((cause as { code: unknown }).code))
    : false;
}
