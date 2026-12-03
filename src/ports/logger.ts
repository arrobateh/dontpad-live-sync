import type { LogLevel } from '../domain/types/config';

export type { LogLevel };

/** Metadados já sanitizados: nunca conteúdo, corpo ou caminho do alvo. */
export type SanitizedLogMeta = Readonly<Record<string, string | number | boolean | undefined>>;

export interface Logger {
  debug(message: string, meta?: SanitizedLogMeta): void;
  info(message: string, meta?: SanitizedLogMeta): void;
  warn(message: string, meta?: SanitizedLogMeta): void;
  error(message: string, meta?: SanitizedLogMeta): void;
}
