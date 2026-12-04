import { DontpadLiveSyncError } from '../errors';
import type { ConflictPolicy, PinnedDocumentRef } from '../types/sync';
import type { ValidatedTarget } from '../types/target';

export class SyncSession {
  readonly id: string;
  readonly target: ValidatedTarget;
  readonly pinnedDocument: PinnedDocumentRef;
  readonly startedAt: number;
  private bootstrappedValue = false;
  private lastModifiedValue = 0;
  private lastSyncedHashValue: string | null = null;
  private lastPublishAtValue: number | null = null;
  private policy: ConflictPolicy = 'safe';

  constructor(params: {
    sessionId: string;
    target: ValidatedTarget;
    pinnedDocument: PinnedDocumentRef;
    startedAt: number;
  }) {
    this.id = params.sessionId;
    this.target = params.target;
    this.pinnedDocument = params.pinnedDocument;
    this.startedAt = params.startedAt;
  }

  get sessionId(): string {
    return this.id;
  }

  get bootstrapped(): boolean {
    return this.bootstrappedValue;
  }

  get lastModified(): number {
    return this.lastModifiedValue;
  }

  get lastSyncedHash(): string | null {
    return this.lastSyncedHashValue;
  }

  get lastPublishAt(): number | null {
    return this.lastPublishAtValue;
  }

  get conflictPolicy(): ConflictPolicy {
    return this.policy;
  }

  isAuthorizedDocument(uri: string): boolean {
    return uri === this.pinnedDocument.uri;
  }

  enableInstructorOverride(): void {
    if (!this.bootstrappedValue) {
      throw new DontpadLiveSyncError(
        'A política instructor_override exige bootstrap confirmado.',
        'bootstrap_required',
      );
    }
    this.policy = 'instructor_override';
  }

  setSafePolicy(): void {
    this.policy = 'safe';
  }

  recordRemoteRead(lastModified: number): void {
    this.assertLastModified(lastModified);
    this.lastModifiedValue = lastModified;
  }

  markBootstrapped(lastModified: number): void {
    this.recordRemoteRead(lastModified);
    this.bootstrappedValue = true;
  }

  recordRemoteMatch(hash: string): void {
    if (!this.bootstrappedValue) throw new Error('A sessão ainda não concluiu o bootstrap.');
    if (!/^[a-f0-9]{64}$/i.test(hash))
      throw new TypeError('O hash do conteúdo deve ser SHA-256 hexadecimal.');
    this.lastSyncedHashValue = hash;
  }

  recordPublished(lastModified: number, hash: string, publishedAt: number): void {
    if (!this.bootstrappedValue) throw new Error('A sessão ainda não concluiu o bootstrap.');
    this.assertLastModified(lastModified);
    if (!/^[a-f0-9]{64}$/i.test(hash))
      throw new TypeError('O hash do conteúdo deve ser SHA-256 hexadecimal.');
    if (!Number.isFinite(publishedAt) || publishedAt < 0) {
      throw new RangeError('publishedAt deve ser um número não negativo.');
    }
    this.lastModifiedValue = lastModified;
    this.lastSyncedHashValue = hash;
    this.lastPublishAtValue = publishedAt;
  }

  private assertLastModified(lastModified: number): void {
    if (!Number.isFinite(lastModified) || lastModified < 0) {
      throw new RangeError('lastModified deve ser um número não negativo.');
    }
  }
}
