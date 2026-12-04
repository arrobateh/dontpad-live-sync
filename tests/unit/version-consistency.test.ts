import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXTENSION_VERSION } from '../../src/domain/version';

const packageJson = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};
const english = JSON.parse(
  readFileSync(new URL('../../package.nls.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;
const portuguese = JSON.parse(
  readFileSync(new URL('../../package.nls.pt-br.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

function collectPlaceholders(value: unknown): string[] {
  if (typeof value === 'string') return [...value.matchAll(/%([^%]+)%/g)].map((match) => match[1]);
  if (Array.isArray(value)) return value.flatMap(collectPlaceholders);
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).flatMap(collectPlaceholders);
  }
  return [];
}

describe('package metadata consistency', () => {
  it('keeps the extension and package versions in sync', () => {
    expect(EXTENSION_VERSION).toBe(packageJson.version);
  });

  it('defines every package localization key in English and Brazilian Portuguese', () => {
    const placeholders = [...new Set(collectPlaceholders(packageJson))];
    const missingEnglish = placeholders.filter((key) => !(key in english));
    const missingPortuguese = placeholders.filter((key) => !(key in portuguese));

    expect(missingEnglish).toEqual([]);
    expect(missingPortuguese).toEqual([]);
  });
});
