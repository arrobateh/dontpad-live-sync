import { createHash } from 'node:crypto';
import type { DocumentSnapshot } from '../types/sync';

export function normalizeLineEndings(content: string): string {
  return content.replace(/\r\n?/g, '\n');
}

export function computeContentHash(normalizedContent: string): string {
  return createHash('sha256').update(normalizedContent, 'utf8').digest('hex');
}

export function createDocumentSnapshot(params: {
  documentUri: string;
  content: string;
  version: number;
  capturedAt: number;
}): DocumentSnapshot {
  const content = normalizeLineEndings(params.content);
  const utf8Bytes = Buffer.byteLength(content, 'utf8');
  return {
    uri: params.documentUri,
    documentUri: params.documentUri,
    content,
    version: params.version,
    capturedAt: params.capturedAt,
    sha256: computeContentHash(content),
    sizeBytes: utf8Bytes,
    utf8Bytes,
  };
}
