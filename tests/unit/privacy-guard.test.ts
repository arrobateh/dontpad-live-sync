import { describe, expect, it } from 'vitest';

import { PrivacyGuardService } from '../../src/application/services/privacy-guard';
import { scanSecrets } from '../../src/infrastructure/security/secret-scanner';
import type { DocumentSnapshot } from '../../src/domain/types/sync';

function snapshot(uri: string, content: string): DocumentSnapshot {
  const bytes = new TextEncoder().encode(content).byteLength;
  return {
    uri,
    documentUri: uri,
    version: 1,
    content,
    sha256: 'not-used-by-privacy-check',
    sizeBytes: bytes,
    utf8Bytes: bytes,
    capturedAt: 0,
  };
}

describe('PrivacyGuardService', () => {
  it('bloqueia arquivos e caminhos sensíveis sem diferenciar maiúsculas', () => {
    const guard = new PrivacyGuardService();
    const paths = [
      'file:///workspace/.env',
      'file:///workspace/.ENV.production',
      'file:///workspace/certs/server.PEM',
      'file:///workspace/keys/id_rsa',
      'file:///workspace/private/.SSH/config',
      'file:///workspace/.aws/credentials',
      'file:///workspace/app/secrets.json',
      'file:///workspace/app/myCredentialBackup.txt',
    ];

    for (const uri of paths) {
      expect(guard.check(snapshot(uri, 'conteúdo simples')).reasonCode).toBe('SENSITIVE_PATH');
    }
  });

  it('normaliza caminhos Windows e limita secret/credential ao basename', () => {
    const guard = new PrivacyGuardService();
    expect(
      guard.check(snapshot(String.raw`file:///workspace\\.ssh\\id_ed25519`, 'texto')).reasonCode,
    ).toBe('SENSITIVE_PATH');
    expect(
      guard.check(snapshot(String.raw`file:///workspace\\.aws\\credentials`, 'texto')).reasonCode,
    ).toBe('SENSITIVE_PATH');
    expect(
      guard.check(snapshot('file:///workspace/docs/secrets/examples.ts', 'texto educacional'))
        .allowed,
    ).toBe(true);
    expect(
      guard.check(snapshot('file:///workspace/docs/credential-management/lesson.ts', 'texto'))
        .allowed,
    ).toBe(true);
  });

  it('permite padrões sensíveis adicionais no construtor', () => {
    const guard = new PrivacyGuardService({ additionalSensitivePatterns: ['*.private'] });

    expect(guard.check(snapshot('file:///workspace/a.private', 'texto')).allowed).toBe(false);
  });

  it('detecta segredos sem incluir o valor literal na mensagem ou nos findings', () => {
    const secret = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789';
    const result = new PrivacyGuardService().check(
      snapshot('file:///workspace/example.ts', `const token = '${secret}';`),
    );
    const output = JSON.stringify({ message: result.message, findings: result.findings });

    expect(result.allowed).toBe(false);
    expect(result.reasonCode).toBe('SECRET_DETECTED');
    expect(result.findings).toEqual([
      { ruleId: 'github-token', category: 'access-token', line: 1 },
      { ruleId: 'literal-secret-assignment', category: 'hardcoded-secret', line: 1 },
    ]);
    expect(output).not.toContain(secret);
  });

  it('exige comprimento mínimo seguro para padrões curtos como sk-', () => {
    const guard = new PrivacyGuardService();
    expect(guard.check(snapshot('file:///workspace/note.ts', 'sk-short12')).allowed).toBe(true);
    expect(
      guard.check(snapshot('file:///workspace/note.ts', `sk-${'a'.repeat(20)}`)).reasonCode,
    ).toBe('SECRET_DETECTED');
  });

  it('aprova código educacional limpo', () => {
    const result = new PrivacyGuardService().check(
      snapshot(
        'file:///workspace/lesson.ts',
        "const message = 'Never commit your password or API key';\nconsole.log('hello');",
      ),
    );

    expect(result).toEqual({ allowed: true });
  });

  it('bloqueia excedente em bytes UTF-8', () => {
    const guard = new PrivacyGuardService({ maxBytes: 4 });
    const result = guard.check(snapshot('file:///workspace/note.txt', 'ééé'));

    expect(result.allowed).toBe(false);
    expect(result.reasonCode).toBe('CONTENT_TOO_LARGE');
  });

  it('valida o tamanho antes de procurar segredos', () => {
    const guard = new PrivacyGuardService({ maxBytes: 32 });
    const result = guard.check(snapshot('file:///workspace/note.txt', `ghp_${'a'.repeat(100)}`));

    expect(result.reasonCode).toBe('CONTENT_TOO_LARGE');
  });

  it('escaneia uma linha única adversarial de 64 KiB sem backtracking patológico', () => {
    const nearMatch = `password='${'a'.repeat(65526)}`;
    expect(nearMatch).toHaveLength(65536);
    expect(scanSecrets(nearMatch)).toEqual([]);
  });

  it('bloqueia excedente após serialização URL-encoded', () => {
    const content = 'a&b';
    const rawBytes = new TextEncoder().encode(content).byteLength;
    const encodedBytes = new TextEncoder().encode(
      new URLSearchParams({ text: content }).toString(),
    ).byteLength;
    const guard = new PrivacyGuardService({ maxBytes: rawBytes });
    const result = guard.check(snapshot('file:///workspace/note.txt', content));

    expect(encodedBytes).toBeGreaterThan(rawBytes);
    expect(result.allowed).toBe(false);
    expect(result.reasonCode).toBe('CONTENT_TOO_LARGE');
  });
});
