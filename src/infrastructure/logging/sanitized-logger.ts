import type { LogLevel } from '../../domain/types/config';
import type { Logger, SanitizedLogMeta } from '../../ports/logger';

export type LogSink = (line: string) => void;

const LOG_LEVELS: readonly LogLevel[] = ['error', 'warn', 'info', 'debug'];
const SENSITIVE_META_KEY =
  /(?:text|body|content|payload|secret|token|password|authorization|cookie|hash|sha256|pagepath|targetpath)/i;
const DONTPAD_URL = /https?:\/\/(?:www\.)?(?:api\.)?dontpad\.com(?::\d+)?(?:\/[^\s"'<>]*)?/gi;
const LIVEPAD_URL = /https?:\/\/pad\.xuxaserver\.live(?::\d+)?(?:\/[^\s"'<>]*)?/gi;
const PAD_API_PATH = /(https?:\/\/[^\s"'<>]+?\/api\/v1\/pads\/)[^\s"'<>]*/gi;

function sanitizeString(value: string): string {
  return value
    .replace(PAD_API_PATH, '$1***')
    .replace(LIVEPAD_URL, (url) => {
      const origin = url.match(/^https?:\/\/pad\.xuxaserver\.live(?::\d+)?/i)?.[0];
      if (!origin) return url;
      if (/\/api\/v1\/pads\/\*\*\*/i.test(url)) return `${origin}/api/v1/pads/***`;
      return `${origin}/***`;
    })
    .replace(DONTPAD_URL, (url) => {
      const origin = url.match(/^https?:\/\/(?:www\.)?(?:api\.)?dontpad\.com(?::\d+)?/i)?.[0];
      return origin ? `${origin}/***` : url;
    });
}

function sanitizeValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (value instanceof Error) {
    const fields: Record<string, unknown> = {
      name: sanitizeString(value.name),
      message: sanitizeString(value.message),
    };
    if (value.stack !== undefined) fields.stack = sanitizeString(value.stack);
    if ('cause' in value) fields.cause = sanitizeValue(value.cause, seen);
    for (const [key, nested] of Object.entries(value)) {
      if (
        key !== 'name' &&
        key !== 'message' &&
        key !== 'stack' &&
        key !== 'cause' &&
        !SENSITIVE_META_KEY.test(key)
      ) {
        fields[key] = sanitizeValue(nested, seen);
      }
    }
    return fields;
  }

  if (Array.isArray(value)) return value.map((entry) => sanitizeValue(entry, seen));

  const fields: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (!SENSITIVE_META_KEY.test(key)) fields[key] = sanitizeValue(nested, seen);
  }
  return fields;
}

/** Logger sem dependência de plataforma, com filtragem e sanitização na fronteira de saída. */
export class SanitizedLogger implements Logger {
  private threshold: number;
  private readonly sink: LogSink;

  constructor(level: LogLevel = 'info', sink: LogSink = (line) => console.log(line)) {
    this.threshold = LOG_LEVELS.indexOf(level);
    this.sink = sink;
  }

  setLevel(level: LogLevel): void {
    this.threshold = LOG_LEVELS.indexOf(level);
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
    const fields = sanitizeValue(meta ?? {}, new WeakSet<object>()) as Record<string, unknown>;
    const suffix = Object.keys(fields).length === 0 ? '' : ` ${JSON.stringify(fields)}`;
    this.sink(`${level.toUpperCase()} ${sanitizeString(message)}${suffix}`);
  }
}
