import { InvalidTargetError, UnauthorizedEndpointError } from '../errors';

export interface EndpointPreset {
  readonly id: string;
  readonly label: string;
  readonly baseUrl: string;
  readonly providerId: string;
  readonly isDefault?: boolean;
}

export interface TargetInput {
  baseUrl: string;
  pagePath: string;
}

export interface ValidatedTarget {
  readonly providerId: string;
  readonly baseUrl: string;
  readonly pagePath: string;
  readonly canonicalUrl: string;
  readonly maskedPath: string;
}

export const MASKED_PATH_PLACEHOLDER = '***';
export const MAX_PAGE_PATH_LENGTH = 256;
export const MAX_PAGE_PATH_DEPTH = 10;

export const DEFAULT_DONTPAD_BASE_URL = 'https://dontpad.com/';
export const DEFAULT_LIVEPAD_BASE_URL = 'https://pad.xuxaserver.live/';

export const LIVEPAD_ENDPOINT_PRESETS: readonly EndpointPreset[] = [
  {
    id: 'xuxaserver-livepad',
    label: 'XuxaServer LivePad',
    baseUrl: DEFAULT_LIVEPAD_BASE_URL,
    providerId: 'livepad',
    isDefault: true,
  },
];

export const DONTPAD_ALLOWED_BASE_URLS = [
  'https://dontpad.com/',
  'https://www.dontpad.com/',
] as const;

export const DONTPAD_ENDPOINT_PRESETS: readonly EndpointPreset[] = [
  {
    id: 'dontpad',
    label: 'Dontpad',
    baseUrl: DEFAULT_DONTPAD_BASE_URL,
    providerId: 'dontpad',
    isDefault: true,
  },
  {
    id: 'dontpad-www',
    label: 'Dontpad (www)',
    baseUrl: 'https://www.dontpad.com/',
    providerId: 'dontpad',
  },
];

function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

function maskPath(path: string): string {
  const characters = Array.from(path);
  if (characters.length <= 6) return MASKED_PATH_PLACEHOLDER;
  return `${characters.slice(0, 3).join('')}***${characters.slice(-3).join('')}`;
}

/**
 * Compõe `baseUrl` + `pagePath` e valida o destino de forma defensiva,
 * sem qualquer requisição de rede.
 */
export function composeAndValidateTarget(
  input: TargetInput,
  allowedBaseUrls: readonly string[],
  providerId: string,
): ValidatedTarget {
  const normalizedBaseUrl = validateBaseUrl(input.baseUrl, allowedBaseUrls);
  const pagePath = validatePagePath(input.pagePath);

  return {
    providerId,
    baseUrl: normalizedBaseUrl,
    pagePath,
    canonicalUrl: `${normalizedBaseUrl}${pagePath}`,
    maskedPath: maskPath(pagePath),
  };
}

function validateBaseUrl(raw: string, allowedBaseUrls: readonly string[]): string {
  if (raw.trim() === '') {
    throw new InvalidTargetError('A URL base não pode ser vazia.');
  }
  if (hasControlCharacters(raw)) {
    throw new InvalidTargetError('A URL base contém caracteres de controle.');
  }
  if (raw !== raw.trim()) {
    throw new InvalidTargetError('A URL base não pode conter espaços nas extremidades.');
  }
  if (raw.includes('@')) {
    throw new InvalidTargetError('Credenciais embutidas não são permitidas na URL base.');
  }
  if (raw.includes('\\')) {
    throw new InvalidTargetError('Barras invertidas não são permitidas na URL base.');
  }
  if (raw.includes('?') || raw.includes('#')) {
    throw new InvalidTargetError('Query string e fragmento não são permitidos na URL base.');
  }
  assertNoExplicitPort(raw);

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new InvalidTargetError('A URL base é inválida.');
  }

  if (parsed.protocol !== 'https:') {
    throw new InvalidTargetError('A URL base deve usar HTTPS.');
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new InvalidTargetError('Credenciais embutidas não são permitidas na URL base.');
  }
  if (parsed.pathname !== '' && parsed.pathname !== '/') {
    throw new InvalidTargetError('A URL base deve conter apenas a origem e a barra final.');
  }

  const normalized = `${parsed.origin}/`;
  const isAllowed = allowedBaseUrls.some((allowedBaseUrl) => {
    try {
      const allowed = new URL(allowedBaseUrl);
      return (
        allowed.protocol === 'https:' &&
        allowed.username === '' &&
        allowed.password === '' &&
        (allowed.pathname === '' || allowed.pathname === '/') &&
        allowed.search === '' &&
        allowed.hash === '' &&
        `${allowed.origin}/` === normalized
      );
    } catch {
      return false;
    }
  });

  if (!isAllowed) {
    throw new UnauthorizedEndpointError('A URL base não está na allowlist do provedor.');
  }
  return normalized;
}

function assertNoExplicitPort(raw: string): void {
  const schemeEnd = raw.indexOf('://');
  if (schemeEnd === -1) return;

  const authorityStart = schemeEnd + 3;
  const rest = raw.slice(authorityStart);
  const authorityEnd = rest.search(/[/?#]/);
  const authority = authorityEnd === -1 ? rest : rest.slice(0, authorityEnd);
  const host = authority.includes('@')
    ? authority.slice(authority.lastIndexOf('@') + 1)
    : authority;

  if (host.includes(':')) {
    throw new InvalidTargetError('Portas explícitas não são permitidas na URL base.');
  }
}

export function composeAndValidateCustomHttpsTarget(
  input: TargetInput,
  providerId: string,
): ValidatedTarget {
  const normalizedBaseUrl = validateCustomHttpsBaseUrl(input.baseUrl);
  const pagePath = validatePagePath(input.pagePath, true);
  return {
    providerId,
    baseUrl: normalizedBaseUrl,
    pagePath,
    canonicalUrl: `${normalizedBaseUrl}${pagePath}`,
    maskedPath: maskPath(pagePath),
  };
}

function validateCustomHttpsBaseUrl(raw: string): string {
  if (raw.trim() === '') throw new InvalidTargetError('A URL base não pode ser vazia.');
  if (hasControlCharacters(raw))
    throw new InvalidTargetError('A URL base contém caracteres de controle.');
  if (raw !== raw.trim())
    throw new InvalidTargetError('A URL base não pode conter espaços nas extremidades.');
  if (raw.includes('@'))
    throw new InvalidTargetError('Credenciais embutidas não são permitidas na URL base.');
  if (raw.includes('\\'))
    throw new InvalidTargetError('Barras invertidas não são permitidas na URL base.');
  if (raw.includes('?') || raw.includes('#'))
    throw new InvalidTargetError('Query string e fragmento não são permitidos na URL base.');
  assertNoExplicitPort(raw);

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new InvalidTargetError('A URL base é inválida.');
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
    throw new InvalidTargetError('A URL base deve usar HTTPS sem credenciais.');
  }
  if (parsed.pathname !== '' && parsed.pathname !== '/') {
    throw new InvalidTargetError('A URL base deve conter apenas a origem e a barra final.');
  }
  if (parsed.search !== '' || parsed.hash !== '') {
    throw new InvalidTargetError('Query string e fragmento não são permitidos na URL base.');
  }

  const hostname = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    isPrivateIpLiteral(hostname)
  ) {
    throw new InvalidTargetError('Hosts locais ou endereços IP privados não são permitidos.');
  }
  return `${parsed.origin}/`;
}

function isPrivateIpLiteral(hostname: string): boolean {
  const ipv4 = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const octets = ipv4.slice(1).map(Number);
    if (octets.some((octet) => octet < 0 || octet > 255)) return true;
    const [first, second] = octets;
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    );
  }
  if (!hostname.includes(':')) return false;
  // Somente IPv6 global unicast (2000::/3) é aceito; isso também bloqueia
  // loopback, endereços não especificados, ULA, link-local e IPv4 mapeado.
  return !/^[23]/.test(hostname);
}

function validatePagePath(raw: string, livepadStrict = false): string {
  if (raw.trim() === '') {
    throw new InvalidTargetError('O caminho da página não pode ser vazio.');
  }
  if (hasControlCharacters(raw)) {
    throw new InvalidTargetError('O caminho da página contém caracteres de controle.');
  }
  if (raw !== raw.trim()) {
    throw new InvalidTargetError('O caminho da página não pode conter espaços nas extremidades.');
  }
  if (raw.includes(' ')) {
    throw new InvalidTargetError('Espaços internos não são permitidos no caminho da página.');
  }
  if (raw.includes('?') || raw.includes('#')) {
    throw new InvalidTargetError(
      'Query string e fragmento não são permitidos no caminho da página.',
    );
  }
  if (raw.includes('\\')) {
    throw new InvalidTargetError('Barras invertidas não são permitidas no caminho da página.');
  }
  if (raw.includes('%')) {
    throw new InvalidTargetError('Codificação percentual não é permitida no caminho da página.');
  }

  const normalized = stripEdgeSlashes(raw);
  if (normalized.length > MAX_PAGE_PATH_LENGTH) {
    throw new InvalidTargetError('O caminho da página excede o limite de comprimento.');
  }
  if (normalized === '') {
    throw new InvalidTargetError('O caminho da página não pode ser vazio.');
  }
  if (normalized.includes('//')) {
    throw new InvalidTargetError('Barras duplas internas não são permitidas no caminho da página.');
  }

  const segments = normalized.split('/');
  if (segments.length > MAX_PAGE_PATH_DEPTH) {
    throw new InvalidTargetError('O caminho da página excede o limite de profundidade.');
  }
  if (segments.some((segment) => segment === '')) {
    throw new InvalidTargetError('Segmentos vazios não são permitidos no caminho da página.');
  }
  if (segments.some((segment) => !/^[A-Za-z0-9._-]+$/.test(segment))) {
    throw new InvalidTargetError('O caminho da página contém caracteres não permitidos.');
  }
  if (segments.some((segment) => segment === '..' || segment === '.')) {
    throw new InvalidTargetError('Segmentos de caminho relativos não são permitidos.');
  }
  if (segments.some((segment) => isReservedSegment(segment, livepadStrict))) {
    throw new InvalidTargetError(
      'Rotas e sufixos reservados não são permitidos no caminho da página.',
    );
  }

  return normalized;
}

function isReservedSegment(segment: string, livepadStrict: boolean): boolean {
  const lowered = segment.toLowerCase();
  return (
    lowered === 'validate-turnstile' ||
    (livepadStrict && ['api', 'healthz', 'assets'].includes(lowered)) ||
    lowered.startsWith('policy-') ||
    lowered.endsWith('.json')
  );
}

function stripEdgeSlashes(value: string): string {
  return value.replace(/^\/+/, '').replace(/\/+$/, '');
}
