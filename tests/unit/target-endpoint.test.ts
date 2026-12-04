import { describe, expect, it } from 'vitest';

import { InvalidTargetError, UnauthorizedEndpointError } from '../../src/domain/errors';
import {
  composeAndValidateTarget,
  DEFAULT_DONTPAD_BASE_URL,
  DONTPAD_ALLOWED_BASE_URLS,
  DONTPAD_ENDPOINT_PRESETS,
} from '../../src/domain/types/target';

const compose = (baseUrl: string, pagePath: string) =>
  composeAndValidateTarget({ baseUrl, pagePath }, DONTPAD_ALLOWED_BASE_URLS, 'dontpad');

describe('composeAndValidateTarget', () => {
  it('compõe a base default com a página aularesidencia', () => {
    const target = compose(DEFAULT_DONTPAD_BASE_URL, 'aularesidencia');

    expect(target.providerId).toBe('dontpad');
    expect(target.baseUrl).toBe('https://dontpad.com/');
    expect(target.pagePath).toBe('aularesidencia');
    expect(target.canonicalUrl).toBe('https://dontpad.com/aularesidencia');
  });

  it('aceita subcaminhos', () => {
    const target = compose('https://dontpad.com/', 'residencia/aula-01');

    expect(target.pagePath).toBe('residencia/aula-01');
    expect(target.canonicalUrl).toBe('https://dontpad.com/residencia/aula-01');
  });

  it('expõe presets com o preset padrão marcado', () => {
    expect(DONTPAD_ENDPOINT_PRESETS).toEqual([
      {
        id: 'dontpad',
        label: 'Dontpad',
        baseUrl: 'https://dontpad.com/',
        providerId: 'dontpad',
        isDefault: true,
      },
      {
        id: 'dontpad-www',
        label: 'Dontpad (www)',
        baseUrl: 'https://www.dontpad.com/',
        providerId: 'dontpad',
      },
    ]);
  });

  it('aceita a base www da allowlist', () => {
    const target = compose('https://www.dontpad.com/', 'aularesidencia');

    expect(target.baseUrl).toBe('https://www.dontpad.com/');
    expect(target.canonicalUrl).toBe('https://www.dontpad.com/aularesidencia');
  });

  it('normaliza barras extras nas extremidades do caminho', () => {
    expect(compose('https://dontpad.com/', '///aula///').canonicalUrl).toBe(
      'https://dontpad.com/aula',
    );
    expect(compose('https://dontpad.com', '/aularesidencia/').pagePath).toBe('aularesidencia');
    expect(compose('https://dontpad.com/', 'aula/').canonicalUrl).toBe('https://dontpad.com/aula');
  });

  it('rejeita caminhos na URL base', () => {
    expect(() => compose('https://dontpad.com/path/', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com///', 'aula')).toThrow(InvalidTargetError);
  });

  it('rejeita HTTP', () => {
    expect(() => compose('http://dontpad.com/', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('http://dontpad.com/', 'aula')).toThrow(/HTTPS/);
  });

  it('rejeita URL base vazia e credenciais embutidas', () => {
    expect(() => compose('', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://user:pass@dontpad.com/', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://user@dontpad.com/', 'aula')).toThrow(/Credenciais/);
    expect(() => compose('https://@dontpad.com/', 'aula')).toThrow(/Credenciais/);
    expect(() => compose('https:\\\\dontpad.com/', 'aula')).toThrow(InvalidTargetError);
  });

  it('rejeita porta explícita, inclusive a padrão antes da normalização', () => {
    expect(() => compose('https://dontpad.com:443/', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com:8443/', 'aula')).toThrow(/Portas/);
  });

  it('rejeita query string', () => {
    expect(() => compose('https://dontpad.com/?x=1', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'aula?x=1')).toThrow(/Query string/);
  });

  it('rejeita fragmento', () => {
    expect(() => compose('https://dontpad.com/#frag', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'aula#frag')).toThrow(/fragmento/);
  });

  it("rejeita segmentos '.' e '..'", () => {
    expect(() => compose('https://dontpad.com/', '..')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', '.')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'a/../b')).toThrow(/relativos/);
    expect(() => compose('https://dontpad.com/', 'turma/../../etc')).toThrow(InvalidTargetError);
  });

  it("rejeita '//' interno e barra invertida", () => {
    expect(() => compose('https://dontpad.com/', 'a//b')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'a\\b')).toThrow(/invertidas/);
  });

  it('rejeita caracteres de controle C0 e C1', () => {
    expect(() => compose('https://dontpad.com/', 'au\u0000la')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'aula\n')).toThrow(/controle/);
    expect(() => compose('https://dontpad.com/', 'aula\u007f')).toThrow(/controle/);
    expect(() => compose('https://dontpad.com/', 'aula\u0085')).toThrow(/controle/);
    expect(() => compose('https://dontpad.com\u0085/', 'aula')).toThrow(/controle/);
  });

  it('rejeita caminhos com espaços nas bordas ou no interior', () => {
    expect(() => compose('https://dontpad.com/', ' aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'aula ')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'aula da turma')).toThrow(InvalidTargetError);
    expect(() => compose(' https://dontpad.com/', 'aula')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/ ', 'aula')).toThrow(InvalidTargetError);
  });

  it('rejeita codificação percentual e nomes que tentam contornar rotas reservadas', () => {
    for (const path of ['%2e%2e', '%2f', 'policy%2dcontent', 'foo.js%6fn']) {
      expect(() => compose('https://dontpad.com/', path)).toThrow(InvalidTargetError);
    }
  });

  it('rejeita Unicode e homógrafos no caminho', () => {
    expect(() => compose('https://dontpad.com/', 'aula-é')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'pаypal')).toThrow(InvalidTargetError);
  });

  it('rejeita comprimento e profundidade acima dos limites', () => {
    expect(() => compose('https://dontpad.com/', 'a'.repeat(257))).toThrow(/comprimento/);
    expect(() => compose('https://dontpad.com/', Array(11).fill('a').join('/'))).toThrow(
      /profundidade/,
    );
  });

  it('rejeita rotas e sufixos reservados em qualquer segmento', () => {
    expect(() => compose('https://dontpad.com/', 'validate-turnstile')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'policy-content')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'foo.json')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', 'sub/foo.body.json')).toThrow(/reservados/);
    expect(() => compose('https://dontpad.com/', 'sub/policy-content')).toThrow(/reservados/);
  });

  it('rejeita base fora da allowlist', () => {
    expect(() => compose('https://example.com/', 'aula')).toThrow(UnauthorizedEndpointError);
    expect(() => compose('https://dontpad.com.example.com/', 'aula')).toThrow(
      UnauthorizedEndpointError,
    );
    expect(() => compose('https://api.dontpad.com/', 'aula')).toThrow(/allowlist/);
  });

  it('rejeita caminho vazio ou composto apenas por espaços', () => {
    expect(() => compose('https://dontpad.com/', '')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', '  \t ')).toThrow(InvalidTargetError);
    expect(() => compose('https://dontpad.com/', '///')).toThrow(InvalidTargetError);
  });

  it('mascara o caminho para que ele nunca seja exposto por inteiro', () => {
    const longerPath = compose(DEFAULT_DONTPAD_BASE_URL, 'aularesidencia');
    const shortPath = compose(DEFAULT_DONTPAD_BASE_URL, 'aula');

    expect(longerPath.maskedPath).toBe('aul***cia');
    expect(longerPath.maskedPath).not.toContain('aularesidencia');
    expect(shortPath.maskedPath).toBe('***');
  });
});
