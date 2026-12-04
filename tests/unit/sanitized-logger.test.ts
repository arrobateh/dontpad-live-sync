import { describe, expect, it } from 'vitest';
import type { SanitizedLogMeta } from '../../src/ports/logger';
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

    logger.info(`Publicando em http://dontpad.com/${pagePath}`, {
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
      pagePath,
      targetPath: pagePath,
      status: 200,
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('http://dontpad.com/***');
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

  it('mascara paths LivePad e APIs de pads em qualquer host', () => {
    const lines: string[] = [];
    const logger = new SanitizedLogger('debug', (line) => lines.push(line));

    logger.info(
      'GET https://pad.xuxaserver.live/api/v1/pads/private/live e https://selfhost.example/api/v1/pads/custom-page?token=secret',
    );

    expect(lines[0]).toContain('https://pad.xuxaserver.live/api/v1/pads/***');
    expect(lines[0]).toContain('https://selfhost.example/api/v1/pads/***');
    expect(lines[0]).not.toContain('private');
    expect(lines[0]).not.toContain('custom-page');
    expect(lines[0]).not.toContain('token=secret');
    logger.info('Página https://pad.xuxaserver.live/private-page');
    expect(lines[1]).toContain('https://pad.xuxaserver.live/***');
    expect(lines[1]).not.toContain('private-page');
  });

  it('sanitiza objetos e arrays recursivamente, Errors e referências cíclicas', () => {
    const lines: string[] = [];
    const logger = new SanitizedLogger('debug', (line) => lines.push(line));
    const nested: Record<string, unknown> = {
      endpoint: 'http://dontpad.com/turma/aula-secreta',
      pagePath: 'turma/aula-secreta',
      nested: [{ targetPath: 'turma/aula-secreta', detail: 'https://dontpad.com/turma/privada' }],
    };
    nested.self = nested;
    const error = new Error('Falha em http://dontpad.com/turma/erro-secreto');
    error.stack = 'Error: http://dontpad.com/turma/stack-secreto';
    Object.defineProperty(error, 'cause', { value: nested, enumerable: true });

    logger.error('Falha', { nested, error } as unknown as SanitizedLogMeta);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('http://dontpad.com/***');
    expect(lines[0]).toContain('[Circular]');
    expect(lines[0]).toContain('"message":"Falha em http://dontpad.com/***"');
    expect(lines[0]).toContain('"stack":"Error: http://dontpad.com/***"');
    for (const forbidden of ['aula-secreta', 'privada', 'erro-secreto', 'stack-secreto']) {
      expect(lines[0]).not.toContain(forbidden);
    }
  });
});
