import type { LogLevel } from '../../domain/types/config';
import type { Logger, SanitizedLogMeta } from '../../ports/logger';

export type LogSink = (line: string) => void;

const LOG_LEVELS: readonly LogLevel[] = ['error', 'warn', 'info', 'debug'];
const SENSITIVE_META_KEY =
  /(?:text|body|content|payload|secret|token|password|authorization|cookie|hash|sha256)/i;
const DONTPAD_URL = /https:\/\/(?:www\.)?(?:api\.)?dontpad\.com(?::\d+)?(?:\/[^\s"'<>]*)?/gi;

function sanitizeString(value: string): string {
  return value.replace(DONTPAD_URL, (url) => {
    const origin = url.match(/^https:\/\/(?:www\.)?(?:api\.)?dontpad\.com(?::\d+)?/i)?.[0];
    return origin ? `${origin}/***` : url;
  });
}

/** Logger sem dependência de plataforma, com filtragem e sanitização na fronteira de saída. */
export class SanitizedLogger implements Logger {
  private readonly threshold: number;
  private readonly sink: LogSink;

  constructor(level: LogLevel = 'info', sink: LogSink = (line) => console.log(line)) {
    this.threshold = LOG_LEVELS.indexOf(level);
    this.sink = sink;
  }

  debug(message: string, meta?: SanitizedLogMeta): void {
    this.write('debug', message, meta);
  }

  info(message: string, meta?: SanitizedLogMeta): void {
    this.write('info', message, meta);
  }

  warn(message: string, meta?: SanitizedLogMeta): void {
    this.write('warn', message, meta);
  }

  error(message: string, meta?: SanitizedLogMeta): void {
    this.write('error', message, meta);
  }

  private write(level: LogLevel, message: string, meta?: SanitizedLogMeta): void {
    if (LOG_LEVELS.indexOf(level) > this.threshold) return;
    const fields = Object.fromEntries(
      Object.entries(meta ?? {})
        .filter(([key]) => !SENSITIVE_META_KEY.test(key))
        .map(([key, value]) => [key, typeof value === 'string' ? sanitizeString(value) : value]),
    );
    const suffix = Object.keys(fields).length === 0 ? '' : ` ${JSON.stringify(fields)}`;
    this.sink(`${level.toUpperCase()} ${sanitizeString(message)}${suffix}`);
  }
}
