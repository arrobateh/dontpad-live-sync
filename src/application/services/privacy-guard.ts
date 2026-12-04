import type { DocumentSnapshot } from '../../domain/types/sync';
import type { PrivacyCheckResult, PrivacyFinding, PrivacyGuard } from '../../ports/privacy-guard';
import { scanSecrets } from '../../infrastructure/security/secret-scanner';

export interface PrivacyGuardOptions {
  readonly maxBytes?: number;
  readonly secretDetection?: boolean;
  readonly additionalSensitivePatterns?: readonly string[];
}

const DEFAULT_MAX_BYTES = 65536;
const BUILT_IN_SENSITIVE_PATTERNS = [
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '*.p12',
  '*.pfx',
  '*.jks',
  '*.keystore',
  'id_rsa',
  'id_ed25519',
  'credentials.json',
  'secrets.json',
  '.npmrc',
  '.netrc',
  '.htpasswd',
  'kubeconfig',
  '*secret*',
  '*credential*',
  '.ssh/*',
  '.aws/credentials',
] as const;

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

function uriPath(uri: string): string {
  try {
    const parsed = new URL(uri);
    return decodeURIComponent(parsed.pathname).replace(/\\/g, '/');
  } catch {
    try {
      return decodeURIComponent(uri).replace(/\\/g, '/');
    } catch {
      return uri.replace(/\\/g, '/');
    }
  }
}

function isSensitivePath(path: string, patterns: readonly string[]): boolean {
  const normalizedPath = path.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  const segments = normalizedPath.split('/').filter(Boolean);
  const basename = segments.at(-1) ?? '';

  return patterns.some((pattern) => {
    const normalizedPattern = pattern.replace(/\\/g, '/').toLowerCase();
    if (normalizedPattern === '*secret*' || normalizedPattern === '*credential*') {
      return globToRegExp(normalizedPattern).test(basename);
    }
    if (normalizedPattern.includes('/')) {
      const escaped = normalizedPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      return new RegExp(`(?:^|/)${escaped}$`, 'i').test(normalizedPath);
    }
    const matchesSegment = globToRegExp(normalizedPattern);
    return segments.some((segment) => matchesSegment.test(segment));
  });
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

/** Protege documentos e destinos sensíveis sem expor conteúdo detectado. */
export class PrivacyGuardService implements PrivacyGuard {
  private maxBytes: number;
  private secretDetection: boolean;
  private readonly sensitivePatterns: readonly string[];

  constructor(options: PrivacyGuardOptions | readonly string[] = {}) {
    const normalizedOptions: PrivacyGuardOptions = Array.isArray(options)
      ? { additionalSensitivePatterns: options }
      : (options as PrivacyGuardOptions);
    this.maxBytes =
      typeof normalizedOptions.maxBytes === 'number' &&
      Number.isFinite(normalizedOptions.maxBytes) &&
      normalizedOptions.maxBytes > 0
        ? normalizedOptions.maxBytes
        : DEFAULT_MAX_BYTES;
    this.secretDetection = normalizedOptions.secretDetection ?? true;
    this.sensitivePatterns = [
      ...BUILT_IN_SENSITIVE_PATTERNS,
      ...(normalizedOptions.additionalSensitivePatterns ?? []),
    ];
  }

  updateOptions(options: { maxBytes: number; secretDetection: boolean }): void {
    if (Number.isFinite(options.maxBytes) && options.maxBytes > 0) {
      this.maxBytes = options.maxBytes;
    }
    this.secretDetection = options.secretDetection;
  }

  check(snapshot: DocumentSnapshot): PrivacyCheckResult {
    if (isSensitivePath(uriPath(snapshot.uri), this.sensitivePatterns)) {
      return {
        allowed: false,
        reasonCode: 'SENSITIVE_PATH',
        message:
          'O documento está em um caminho bloqueado por conter dados potencialmente sensíveis.',
      };
    }

    const contentBytes = utf8ByteLength(snapshot.content);
    const encodedBytes = utf8ByteLength(new URLSearchParams({ text: snapshot.content }).toString());
    if (contentBytes > this.maxBytes || encodedBytes > this.maxBytes) {
      return {
        allowed: false,
        reasonCode: 'CONTENT_TOO_LARGE',
        message: 'O documento excede o limite de tamanho permitido para publicação.',
      };
    }

    if (this.secretDetection) {
      const findings: PrivacyFinding[] = scanSecrets(snapshot.content);
      if (findings.length > 0) {
        return {
          allowed: false,
          reasonCode: 'SECRET_DETECTED',
          message: 'O documento contém padrões compatíveis com segredos ou credenciais.',
          findings,
        };
      }
    }

    return { allowed: true };
  }
}
