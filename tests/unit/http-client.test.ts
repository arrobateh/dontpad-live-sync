import { describe, expect, it } from 'vitest';
import {
  NetworkError,
  PayloadLimitError,
  TimeoutError,
  UnauthorizedEndpointError,
} from '../../src/domain/errors';
import {
  HttpClient,
  DONT_PAD_USER_AGENT,
  MAX_HTTP_RESPONSE_BYTES,
} from '../../src/infrastructure/http/http-client';
import type { Clock, TimerHandle } from '../../src/ports/clock';

class FakeClock implements Clock {
  time = 0;
  private id = 0;
  private readonly timers = new Map<number, { at: number; callback: () => void }>();

  now(): number {
    return this.time;
  }

  setTimeout(callback: () => void, delayMs: number): TimerHandle {
    const id = ++this.id;
    this.timers.set(id, { at: this.time + delayMs, callback });
    return id as unknown as TimerHandle;
  }

  clearTimeout(handle: TimerHandle): void {
    this.timers.delete(handle as unknown as number);
  }

  advance(ms: number): void {
    this.time += ms;
    for (const [id, timer] of [...this.timers]) {
      if (timer.at <= this.time) {
        this.timers.delete(id);
        timer.callback();
      }
    }
  }
}

const endpoint = 'https://api.dontpad.com/lesson';

describe('HttpClient', () => {
  it('usa redirect:error, User-Agent identificável e request GET', async () => {
    let receivedInit: RequestInit | undefined;
    const client = new HttpClient({
      fetchImpl: async (_input, init) => {
        receivedInit = init;
        return new Response('ok', { status: 200 });
      },
    });

    await client.get(endpoint);
    expect(receivedInit?.method).toBe('GET');
    expect(receivedInit?.redirect).toBe('error');
    expect(new Headers(receivedInit?.headers).get('User-Agent')).toBe(DONT_PAD_USER_AGENT);
    expect(DONT_PAD_USER_AGENT).not.toContain('Mozilla');
  });

  it('força redirect:error no POST mesmo se o init sugerir outro redirect', async () => {
    let receivedInit: RequestInit | undefined;
    const client = new HttpClient({
      fetchImpl: async (_input, init) => {
        receivedInit = init;
        return new Response(null, { status: 200 });
      },
    });

    await client.post(endpoint, { body: 'x' });
    expect(receivedInit?.method).toBe('POST');
    expect(receivedInit?.redirect).toBe('error');
  });

  it('converte redirecionamento bloqueado em UnauthorizedEndpointError', async () => {
    const client = new HttpClient({
      fetchImpl: async () => {
        throw new TypeError('redirect mode is set to error');
      },
    });
    await expect(client.get(endpoint)).rejects.toBeInstanceOf(UnauthorizedEndpointError);
  });

  it('classifica redirect indicado apenas em error.cause', async () => {
    const client = new HttpClient({
      fetchImpl: async () => {
        throw new TypeError('fetch failed', { cause: { code: 'ERR_REDIRECT' } });
      },
    });
    await expect(client.get(endpoint)).rejects.toBeInstanceOf(UnauthorizedEndpointError);
  });

  it('classifica falha de rede', async () => {
    const client = new HttpClient({
      fetchImpl: async () => Promise.reject(new TypeError('offline')),
    });
    await expect(client.get(endpoint)).rejects.toBeInstanceOf(NetworkError);
  });

  it('timeout determinístico aborta a requisição e lança TimeoutError', async () => {
    const clock = new FakeClock();
    let fetchAborted = false;
    const client = new HttpClient({
      clock,
      timeoutMs: 100,
      fetchImpl: async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              fetchAborted = true;
              reject(new DOMException('aborted', 'AbortError'));
            },
            { once: true },
          );
        }),
    });
    const pending = client.get(endpoint);
    clock.advance(100);
    await expect(pending).rejects.toBeInstanceOf(TimeoutError);
    expect(fetchAborted).toBe(true);
  });

  it('absorve rejeição tardia do fetch depois do timeout sem unhandledRejection', async () => {
    const clock = new FakeClock();
    let rejectFetch!: (error: Error) => void;
    const client = new HttpClient({
      clock,
      timeoutMs: 10,
      fetchImpl: () =>
        new Promise<Response>((_resolve, reject) => {
          rejectFetch = reject;
        }),
    });
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      const pending = client.get(endpoint);
      clock.advance(10);
      await expect(pending).rejects.toBeInstanceOf(TimeoutError);
      rejectFetch(new TypeError('late network failure'));
      await Promise.resolve();
      await Promise.resolve();
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('mantém o timeout ativo durante a leitura do corpo', async () => {
    const clock = new FakeClock();
    let bodyStarted!: () => void;
    let failBody!: (error: Error) => void;
    const reading = new Promise<void>((resolve) => (bodyStarted = resolve));
    const client = new HttpClient({
      clock,
      timeoutMs: 25,
      fetchImpl: async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              failBody = (error) => controller.error(error);
              bodyStarted();
              return new Promise<void>(() => undefined);
            },
          }),
        ),
    });
    const pending = client.getText(endpoint);
    await reading;
    clock.advance(25);
    await expect(pending).rejects.toBeInstanceOf(TimeoutError);
    failBody(new Error('body stopped'));
  });

  it('bloqueia respostas maiores que 256 KiB', async () => {
    const client = new HttpClient({
      fetchImpl: async () => new Response('x'.repeat(MAX_HTTP_RESPONSE_BYTES + 1)),
    });
    await expect(client.getText(endpoint)).rejects.toBeInstanceOf(PayloadLimitError);
  });

  it('propaga abort externo como AbortError, sem convertê-lo em timeout', async () => {
    const clock = new FakeClock();
    const external = new AbortController();
    const client = new HttpClient({
      clock,
      timeoutMs: 500,
      fetchImpl: async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('aborted', 'AbortError')),
            { once: true },
          );
        }),
    });
    const pending = client.get(endpoint, { signal: external.signal });
    external.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(clock.time).toBe(0);
  });
});
