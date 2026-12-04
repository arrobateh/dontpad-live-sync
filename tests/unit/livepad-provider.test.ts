import { describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  DontpadLiveSyncError,
  PayloadLimitError,
  RateLimitedError,
  UnauthorizedEndpointError,
} from '../../src/domain/errors';
import {
  LivePadProvider,
  LivepadHttpStatusError,
} from '../../src/infrastructure/providers/livepad/livepad-provider';
import { HttpClient } from '../../src/infrastructure/http/http-client';

function createProvider(
  status = 200,
  body: string | object = { content: 'remote', version: 3 },
  token: string | undefined = 'write-token',
) {
  const fetchImpl = vi.fn(
    async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  const provider = new LivePadProvider({
    httpClient: new HttpClient({ fetchImpl: fetchImpl as typeof fetch }),
    getWriteToken: vi.fn(async () => token),
  });
  return { provider, fetchImpl };
}

const input = { baseUrl: 'https://pad.xuxaserver.live/', pagePath: 'aularesidencia' };

describe('LivePadProvider', () => {
  it('faz GET no endpoint LivePad e valida a resposta', async () => {
    const { provider, fetchImpl } = createProvider(200, { content: 'texto', version: 7 });
    const target = provider.validateTarget(input);
    const result = await provider.read(target);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://pad.xuxaserver.live/api/v1/pads/aularesidencia',
      expect.objectContaining({ method: 'GET', redirect: 'error' }),
    );
    expect(result).toMatchObject({ body: 'texto', lastModified: 7, changed: true, status: 200 });
  });

  it('faz PUT com Bearer token e propaga force/expectedVersion', async () => {
    const { provider, fetchImpl } = createProvider(200, { version: 9, updatedAt: '2026-01-01' });
    const result = await provider.publish(provider.validateTarget(input), 'hello', {
      lastModified: 8,
      force: true,
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('PUT');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer write-token');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json;charset=UTF-8');
    expect(JSON.parse(String(init.body))).toEqual({
      content: 'hello',
      expectedVersion: 8,
      force: true,
    });
    expect(result).toMatchObject({ lastModified: 9, status: 200, bytes: 5 });
  });

  it.each([401, 403, 503])('mapeia HTTP %i como endpoint não autorizado', async (status) => {
    const { provider } = createProvider(status, '');
    await expect(provider.read(provider.validateTarget(input))).rejects.toBeInstanceOf(
      UnauthorizedEndpointError,
    );
  });

  it('recusa publicação sem token antes de fazer fetch', async () => {
    const { provider, fetchImpl } = createProvider(200, {}, '');
    await expect(
      provider.publish(provider.validateTarget(input), 'text', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(UnauthorizedEndpointError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('mapeia conflito e permite enviar force para resolver conflito', async () => {
    const conflict = createProvider(409, '');
    await expect(
      conflict.provider.publish(conflict.provider.validateTarget(input), 'new', {
        lastModified: 2,
        force: false,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
    const forced = createProvider(200, { version: 4 });
    await forced.provider.publish(forced.provider.validateTarget(input), 'new', {
      lastModified: 2,
      force: true,
    });
    expect(
      JSON.parse(
        String((forced.fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body),
      ).force,
    ).toBe(true);
  });

  it('mapeia 413, 429 e demais erros 5xx com statusCode', async () => {
    const tooLarge = createProvider(413, '');
    await expect(
      tooLarge.provider.publish(tooLarge.provider.validateTarget(input), 'x', {
        lastModified: 0,
        force: false,
      }),
    ).rejects.toBeInstanceOf(PayloadLimitError);
    const limited = createProvider(429, '');
    await expect(
      limited.provider.read(limited.provider.validateTarget(input)),
    ).rejects.toBeInstanceOf(RateLimitedError);
    const failed = createProvider(502, '');
    await expect(failed.provider.read(failed.provider.validateTarget(input))).rejects.toMatchObject(
      {
        statusCode: 502,
      },
    );
    await expect(
      failed.provider.read(failed.provider.validateTarget(input)),
    ).rejects.toBeInstanceOf(LivepadHttpStatusError);
  });

  it('limita o tamanho da publicação em bytes UTF-8 antes do fetch', async () => {
    const { provider, fetchImpl } = createProvider();
    await expect(
      provider.publish(provider.validateTarget(input), 'é'.repeat(32769), {
        lastModified: 0,
        force: false,
      }),
    ).rejects.toBeInstanceOf(PayloadLimitError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('aceita host público HTTPS e rejeita HTTP, localhost, IP privado e rotas reservadas', () => {
    const { provider } = createProvider();
    expect(
      provider.validateTarget({ baseUrl: 'https://pads.example.org', pagePath: 'lesson/page-1' })
        .baseUrl,
    ).toBe('https://pads.example.org/');
    for (const baseUrl of [
      'http://pads.example.org/',
      'https://localhost/',
      'https://service.localhost/',
      'https://pad.local/',
      'https://127.0.0.1/',
      'https://10.1.2.3/',
      'https://192.168.1.1/',
      'https://172.20.1.1/',
      'https://169.254.10.2/',
      'https://[::1]/',
      'https://pads.example.org:443/',
      'https://pads.example.org/path/',
    ]) {
      expect(() => provider.validateTarget({ baseUrl, pagePath: 'lesson' }), baseUrl).toThrow();
    }
    for (const pagePath of ['api', 'healthz', 'assets', 'lesson/api']) {
      expect(() =>
        provider.validateTarget({ baseUrl: 'https://pads.example.org/', pagePath }),
      ).toThrow();
    }
  });

  it('verify lê sob demanda, normaliza LF e compara SHA-256', async () => {
    const { provider, fetchImpl } = createProvider(200, {
      content: 'line 1\r\nline 2\r',
      version: 10,
    });
    const result = await provider.verify(provider.validateTarget(input), 'line 1\nline 2\n');
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(result.matches).toBe(true);
    expect(result.expectedSha256).toBe(result.actualSha256);
  });

  it('valida a versão retornada como inteiro seguro não negativo', async () => {
    const { provider } = createProvider(200, { version: Number.MAX_SAFE_INTEGER + 1 });
    await expect(
      provider.publish(provider.validateTarget(input), 'x', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(DontpadLiveSyncError);
  });
});
