import { describe, expect, it } from 'vitest';
import { SanitizedLogger } from '../../src/infrastructure/logging/sanitized-logger';

describe('SanitizedLogger', () => {
  it('filtra níveis abaixo do limite configurado', () => {
    const lines: string[] = [];
    const logger = new SanitizedLogger('warn', (line) => lines.push(line));

    logger.debug('debug');
    logger.info('info');
    logger.warn('aviso');
    logger.error('erro');

    expect(lines).toEqual(['WARN aviso', 'ERROR erro']);
  });

  it('remove campos sensíveis e mascara paths Dontpad em mensagens e metadados', () => {
    const lines: string[] = [];
    const logger = new SanitizedLogger('debug', (line) => lines.push(line));
    const secret = 'segredo-de-teste';
    const pagePath = 'turma/aula-confidencial';

    logger.info(`Publicando em https://dontpad.com/${pagePath}`, {
      text: 'conteúdo privado',
      body: 'corpo privado',
      content: 'documento privado',
      payload: 'payload privado',
      secret,
      token: secret,
      password: secret,
      authorization: secret,
      cookie: secret,
      hash: 'hash-privado',
      sha256: 'sha-privado',
      endpoint: `https://api.dontpad.com/${pagePath}`,
      status: 200,
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('https://dontpad.com/***');
    expect(lines[0]).toContain('https://api.dontpad.com/***');
    expect(lines[0]).toContain('"status":200');
    for (const forbidden of [
      secret,
      pagePath,
      'conteúdo privado',
      'corpo privado',
      'hash-privado',
    ]) {
      expect(lines[0]).not.toContain(forbidden);
    }
  });
});
