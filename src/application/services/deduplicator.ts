import { computeContentHash, normalizeLineEndings } from '../../domain/entities/document-snapshot';
import type { DocumentSnapshot } from '../../domain/types/sync';

export class ContentDeduplicator {
  isDuplicate(snapshot: DocumentSnapshot, lastSyncedHash: string | null): boolean {
    if (lastSyncedHash === null) return false;
    return computeContentHash(normalizeLineEndings(snapshot.content)) === lastSyncedHash;
  }
}
