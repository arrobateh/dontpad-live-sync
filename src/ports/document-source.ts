import type { DocumentSnapshot } from '../domain/types/sync';

export interface PinnedDocumentRef {
  readonly uri: string;
  readonly languageId: string;
}

export interface DocumentSource {
  pinActiveDocument(): Promise<PinnedDocumentRef>;
  getSnapshot(ref: PinnedDocumentRef): Promise<DocumentSnapshot>;
  onDidChangeDocument(ref: PinnedDocumentRef, listener: () => void): { dispose(): void };
}
