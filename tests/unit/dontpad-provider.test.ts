import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  DontpadLiveSyncError,
  InvalidTargetError,
  PayloadLimitError,
  RateLimitedError,
  UnauthorizedEndpointError,
} from '../../src/domain/errors';
import {
  DONTPAD_API_BASE_URL,
  DontpadProvider,
} from '../../src/infrastructure/providers/dontpad/dontpad-provider';
import { HttpClient } from '../../src/infrastructure/http/http-client';
import type { ValidatedTarget } from '../../src/domain/types/target';
import { MockDontpadFetch } from '../fixtures/mock-dontpad-fetch';

const PATH = 'turma/aula-01';

function fixture() {
  const mock = new MockDontpadFetch();
  const provider = new DontpadProvider({ httpClient: new HttpClient({ fetchImpl: mock.fetch }) });
  const target = provider.validateTarget({ baseUrl: 'https://dontpad.com/', pagePath: PATH });
  return { mock, provider, target };
}

describe('DontpadProvider', () => {
  it('expõe id, presets, capabilities e valida destinos por allowlist', () => {
    const { provider } = fixture();
    expect(provider.id).toBe('dontpad');
    expect(provider.getEndpointPresets()).toHaveLength(2);
    expect(provider.getCapabilities()).toEqual({
      id: 'dontpad',
      supportsRemoteRead: true,
      supportsVerify: true,
      supportsForcePublish: true,
      maxContentBytes: 65536,
      minSyncIntervalMs: 5500,
    });
    expect(() =>
      provider.validateTarget({ baseUrl: 'https://evil.example/', pagePath: 'x' }),
    ).toThrow(UnauthorizedEndpointError);
  });

  it('GET lê o endpoint fixo .body.json com lastModified e normaliza body null', async () => {
    const { mock, provider, target } = fixture();
    const result = await provider.read(target, { lastModified: 42 });

    expect(result).toMatchObject({ changed: false, body: '', lastModified: 0, status: 200 });
    expect(mock.calls[0]?.url).toBe(`${DONTPAD_API_BASE_URL}/${PATH}.body.json?lastModified=42`);
    expect(mock.calls[0]?.method).toBe('GET');
    expectAllUrlsAreFixedApi(mock.calls);
  });

  it('valida shape da resposta GET e classifica JSON/shape inválidos', async () => {
    const invalidJson = new DontpadProvider({
      httpClient: new HttpClient({ fetchImpl: async () => new Response('{bad') }),
    });
    await expect(
      invalidJson.read(
        invalidJson.validateTarget({ baseUrl: 'https://dontpad.com/', pagePath: 'x' }),
      ),
    ).rejects.toBeInstanceOf(DontpadLiveSyncError);

    const invalidShape = new DontpadProvider({
      httpClient: new HttpClient({
        fetchImpl: async () => Response.json({ changed: 1, body: false, lastModified: Infinity }),
      }),
    });
    await expect(
      invalidShape.read(
        invalidShape.validateTarget({ baseUrl: 'https://dontpad.com/', pagePath: 'x' }),
      ),
    ).rejects.toThrow(/formato inválido/);
  });

  it('revalida providerId, pagePath e lastModified em read, publish e verify', async () => {
    const { mock, provider, target } = fixture();
    const wrongProvider = { ...target, providerId: 'other' } as ValidatedTarget;
    const emptyPath = { ...target, pagePath: '  ' } as ValidatedTarget;

    await expect(provider.read(wrongProvider)).rejects.toBeInstanceOf(InvalidTargetError);
    await expect(provider.read(emptyPath)).rejects.toBeInstanceOf(InvalidTargetError);
    await expect(
      provider.read(target, { lastModified: Number.POSITIVE_INFINITY }),
    ).rejects.toBeInstanceOf(InvalidTargetError);
    await expect(
      provider.publish(target, 'x', { lastModified: -1, force: false }),
    ).rejects.toBeInstanceOf(InvalidTargetError);
    await expect(
      provider.publish(wrongProvider, 'x', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(InvalidTargetError);
    await expect(provider.verify(emptyPath, 'x')).rejects.toBeInstanceOf(InvalidTargetError);
    expect(mock.calls).toHaveLength(0);
  });

  it('classifica status GET 429, 401/403, 5xx e outros não-2xx', async () => {
    const { mock, provider, target } = fixture();
    mock.enqueueResponse('GET', 429, { error: 'slow-down' }, { 'Retry-After': '3' });
    await expect(provider.read(target)).rejects.toMatchObject<Partial<RateLimitedError>>({
      retryAfterMs: 3000,
    });

    mock.enqueueResponse('GET', 403, { error: 'forbidden' });
    await expect(provider.read(target)).rejects.toBeInstanceOf(UnauthorizedEndpointError);

    mock.enqueueResponse('GET', 503, { error: 'unavailable' });
    await expect(provider.read(target)).rejects.toMatchObject({ statusCode: 503 });

    mock.enqueueResponse('GET', 404, { error: 'missing' });
    await expect(provider.read(target)).rejects.toBeInstanceOf(DontpadLiveSyncError);
    expectAllUrlsAreFixedApi(mock.calls);
  });

  it('POST envia formulário UTF-8 no endpoint API fixo e retorna bytes do conteúdo', async () => {
    const { mock, provider, target } = fixture();
    const result = await provider.publish(target, 'olá & tchau', { lastModified: 0, force: false });

    expect(result).toMatchObject({ lastModified: 1, status: 200, bytes: 12 });
    const call = mock.calls[0];
    expect(call?.url).toBe(`${DONTPAD_API_BASE_URL}/${PATH}`);
    expect(call?.method).toBe('POST');
    expect(call?.headers.get('Content-Type')).toBe(
      'application/x-www-form-urlencoded;charset=UTF-8',
    );
    expect(call?.body?.get('text')).toBe('olá & tchau');
    expect(call?.body?.get('lastModified')).toBe('0');
    expect(call?.body?.get('force')).toBe('false');
    expectAllUrlsAreFixedApi(mock.calls);
  });

  it('rejeita limite UTF-8 bruto e limite pós urlencoded antes do HTTP', async () => {
    const { mock, provider, target } = fixture();
    await expect(
      provider.publish(target, 'éé', { lastModified: 0, force: false, maxBytes: 3 }),
    ).rejects.toBeInstanceOf(PayloadLimitError);
    await expect(
      provider.publish(target, 'a&b', { lastModified: 0, force: false, maxBytes: 3 }),
    ).rejects.toBeInstanceOf(PayloadLimitError);
    await expect(
      provider.publish(target, 'x'.repeat(65537), { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(PayloadLimitError);
    expect(mock.calls).toHaveLength(0);
  });

  it('classifica conflito 400 e nesting-limit-reached 400', async () => {
    const { mock, provider, target } = fixture();
    mock.setRemote(PATH, 'remote', 5);
    await expect(
      provider.publish(target, 'local', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(ConflictError);

    const deeplyNested = provider.validateTarget({
      baseUrl: 'https://dontpad.com/',
      pagePath: 'a/b/c/d/e',
    });
    await expect(
      provider.publish(deeplyNested, 'local', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(InvalidTargetError);
    expectAllUrlsAreFixedApi(mock.calls);
  });

  it('classifica POST 429, 401/403, 5xx e respostas inesperadas', async () => {
    const { mock, provider, target } = fixture();
    mock.enqueueResponse('POST', 429, { error: 'limited' }, { 'Retry-After': '2' });
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toMatchObject({
      retryAfterMs: 2000,
    });

    mock.enqueueResponse('POST', 401, { error: 'unauthorized' });
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(UnauthorizedEndpointError);

    mock.enqueueResponse('POST', 503, { error: 'unavailable' });
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toMatchObject({
      statusCode: 503,
    });

    mock.enqueueResponse('POST', 400, { error: 'unknown-client-error' });
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toMatchObject({
      name: 'DontpadLiveSyncError',
      code: 'unexpected_http_response',
    });

    mock.enqueueResponse('POST', 418, { error: 'unexpected' });
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toBeInstanceOf(DontpadLiveSyncError);
    expectAllUrlsAreFixedApi(mock.calls);
  });

  it('rejeita timestamp vazio, HTML de captive portal e números inválidos em HTTP 200', async () => {
    for (const body of ['', '<html>login required</html>', '1.5', '9007199254740992']) {
      const provider = new DontpadProvider({
        httpClient: new HttpClient({ fetchImpl: async () => new Response(body, { status: 200 }) }),
      });
      const target = provider.validateTarget({ baseUrl: 'https://dontpad.com/', pagePath: 'x' });
      await expect(
        provider.publish(target, 'x', { lastModified: 0, force: false }),
      ).rejects.toMatchObject({
        name: 'DontpadLiveSyncError',
        code: 'invalid_response',
      });
    }
  });

  it('parseia Retry-After HTTP-date e nunca retorna NaN', async () => {
    const { mock, provider, target } = fixture();
    mock.enqueueResponse(
      'POST',
      429,
      { error: 'limited' },
      { 'Retry-After': 'Wed, 01 Jan 2099 00:00:00 GMT' },
    );
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toMatchObject({ retryAfterMs: expect.any(Number) });

    mock.enqueueResponse('POST', 429, { error: 'limited' }, { 'Retry-After': '1e999' });
    await expect(
      provider.publish(target, 'x', { lastModified: 0, force: false }),
    ).rejects.toMatchObject({ retryAfterMs: null });
  });

  it('verify faz read completo desde lastModified 0 e compara conteúdo normalizado + SHA-256', async () => {
    const { mock, provider, target } = fixture();
    mock.setRemote(PATH, 'linha\r\nfinal', 9);
    const result = await provider.verify(target, 'linha\nfinal');

    expect(result?.matches).toBe(true);
    expect(result?.expectedSha256).toBe(result?.actualSha256);
    expect(result?.bytes).toBe(new TextEncoder().encode('linha\nfinal').byteLength);
    expect(mock.calls[0]?.url).toBe(`${DONTPAD_API_BASE_URL}/${PATH}.body.json?lastModified=0`);
    expectAllUrlsAreFixedApi(mock.calls);
  });

  it('verify informa divergência após normalizar line endings', async () => {
    const { mock, provider, target } = fixture();
    mock.setRemote(PATH, 'remote', 2);
    const result = await provider.verify(target, 'local');
    expect(result?.matches).toBe(false);
    expect(result?.expectedSha256).not.toBe(result?.actualSha256);
  });
});

function expectAllUrlsAreFixedApi(calls: readonly { url: string }[]): void {
  expect(calls.length).toBeGreaterThan(0);
  for (const call of calls) expect(new URL(call.url).origin).toBe(DONTPAD_API_BASE_URL);
}
