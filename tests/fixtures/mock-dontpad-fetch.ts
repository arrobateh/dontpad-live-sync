export interface MockDontpadRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly body: URLSearchParams | null;
}

interface PageState {
  body: string;
  lastModified: number;
}

interface QueuedResponse {
  readonly method: string;
  readonly status: number;
  readonly body: unknown;
  readonly headers?: Record<string, string>;
}

/** Fake do protocolo api.dontpad.com; recusa explicitamente qualquer outro host. */
export class MockDontpadFetch {
  readonly calls: MockDontpadRequest[] = [];
  private readonly pages = new Map<string, PageState>();
  private readonly queuedResponses: QueuedResponse[] = [];

  readonly fetch: typeof globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.origin !== 'https://api.dontpad.com') {
      throw new Error(`Mock offline recusou host inesperado: ${url.origin}`);
    }

    const method = (init.method ?? 'GET').toUpperCase();
    const body = parseFormBody(init.body);
    this.calls.push({ url: url.toString(), method, headers: new Headers(init.headers), body });

    const queuedIndex = this.queuedResponses.findIndex((entry) => entry.method === method);
    if (queuedIndex !== -1) {
      const [queued] = this.queuedResponses.splice(queuedIndex, 1);
      if (queued) return jsonResponse(queued.body, queued.status, queued.headers);
    }

    if (method === 'GET') return this.handleGet(url);
    if (method === 'POST') return this.handlePost(url, body);
    return jsonResponse({ error: 'method-not-allowed' }, 405);
  };

  setRemote(path: string, body: string, lastModified = 1): void {
    this.pages.set(path, { body, lastModified });
  }

  getRemote(path: string): Readonly<PageState> {
    return this.state(path);
  }

  enqueueResponse(
    method: 'GET' | 'POST',
    status: number,
    body: unknown,
    headers?: Record<string, string>,
  ): void {
    this.queuedResponses.push({ method, status, body, headers });
  }

  private handleGet(url: URL): Response {
    if (!url.pathname.endsWith('.body.json')) return jsonResponse({ error: 'not-found' }, 404);
    const path = url.pathname.slice(1, -'.body.json'.length);
    const page = this.state(path);
    const requestedLastModified = Number(url.searchParams.get('lastModified') ?? '0');
    return jsonResponse({
      changed: page.lastModified > requestedLastModified,
      body: page.body === '' ? null : page.body,
      lastModified: page.lastModified,
    });
  }

  private handlePost(url: URL, body: URLSearchParams | null): Response {
    const path = url.pathname.slice(1);
    if (path.split('/').length > 4) {
      return jsonResponse({ error: 'nesting-limit-reached' }, 400);
    }
    if (!body) return jsonResponse({ error: 'missing-form-body' }, 400);
    const page = this.state(path);
    const force = body.get('force') === 'true';
    const requestedLastModified = Number(body.get('lastModified'));
    if (!force && requestedLastModified !== page.lastModified) {
      return jsonResponse({ error: 'update-timestamp-mismatch' }, 400);
    }
    const text = body.get('text');
    if (text === null) return jsonResponse({ error: 'missing-text' }, 400);
    page.body = text;
    page.lastModified += 1;
    return jsonResponse(page.lastModified);
  }

  private state(path: string): PageState {
    let page = this.pages.get(path);
    if (!page) {
      page = { body: '', lastModified: 0 };
      this.pages.set(path, page);
    }
    return page;
  }
}

function parseFormBody(body: unknown): URLSearchParams | null {
  if (body instanceof URLSearchParams) return new URLSearchParams(body);
  if (typeof body === 'string') return new URLSearchParams(body);
  return null;
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}
