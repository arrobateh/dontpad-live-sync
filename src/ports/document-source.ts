import type { DocumentSnapshot, PinnedDocumentRef } from '../domain/types/sync';

export type { PinnedDocumentRef } from '../domain/types/sync';

export interface DocumentSource {
  pinActiveDocument(): Promise<PinnedDocumentRef>;
  getSnapshot(ref: PinnedDocumentRef): Promise<DocumentSnapshot>;
  onDidChangeDocument(ref: PinnedDocumentRef, listener: () => void): { dispose(): void };
}
