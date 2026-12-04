import type { PrivacyFinding } from '../../ports/privacy-guard';

interface SecretRule {
  readonly ruleId: string;
  readonly category: string;
  readonly pattern: RegExp;
}

const SECRET_RULES: readonly SecretRule[] = [
  {
    ruleId: 'private-key-pem',
    category: 'private-key',
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  },
  { ruleId: 'aws-access-key', category: 'cloud-credential', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  {
    ruleId: 'github-token',
    category: 'access-token',
    pattern: /\bghp_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  },
  { ruleId: 'openai-token', category: 'access-token', pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { ruleId: 'slack-token', category: 'access-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{8,}\b/ },
  {
    ruleId: 'jwt-token',
    category: 'access-token',
    pattern: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/,
  },
  {
    ruleId: 'connection-string-password',
    category: 'connection-credential',
    pattern: /\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis):\/\/[^\s/:@]+:[^\s/@]+@/i,
  },
  {
    ruleId: 'literal-secret-assignment',
    category: 'hardcoded-secret',
    pattern:
      /\b(?:password|passwd|secret|api[_-]?key|token)\b\s*["']?\s*[:=]\s*(?:(["'`])(?=[^"'`])[^"'`]+\1|(?!true\b|false\b|null\b|undefined\b)[A-Za-z0-9_./+\-=]+(?![\w$.(/]))/i,
  },
];

/** Detecta padrões de segredo sem incluir o conteúdo encontrado nos resultados. */
export function scanSecrets(content: string): PrivacyFinding[] {
  const findings: PrivacyFinding[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, index) => {
    for (const rule of SECRET_RULES) {
      if (rule.pattern.test(line)) {
        findings.push({ ruleId: rule.ruleId, category: rule.category, line: index + 1 });
      }
    }
  });

  return findings;
}
