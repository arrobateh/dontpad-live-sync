import type { ValidatedTarget } from './target';

export type SyncState =
  'IDLE' | 'READY' | 'SYNCING' | 'PAUSED' | 'CONFLICT' | 'RATE_LIMITED' | 'ERROR' | 'BLOCKED';

export type ConflictPolicy = 'safe' | 'instructor_override';

export interface DocumentSnapshot {
  readonly uri: string;
  readonly version: number;
  readonly content: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly capturedAt: number;
}

export interface SyncSession {
  readonly id: string;
  readonly state: SyncState;
  readonly documentUri: string;
  readonly target: ValidatedTarget;
  readonly conflictPolicy: ConflictPolicy;
  readonly startedAt: number;
  readonly lastConfirmedAt?: number;
}

export interface SyncResult {
  readonly state: SyncState;
  readonly publishedAt: number | null;
  readonly lastModified: number | null;
  readonly bytes: number;
  readonly latencyMs: number;
}

export interface ProviderCapabilities {
  readonly id: string;
  readonly supportsRemoteRead: boolean;
  readonly supportsVerify: boolean;
  readonly supportsForcePublish: boolean;
  readonly maxContentBytes: number;
  readonly minSyncIntervalMs: number;
}

export interface ReadResult {
  readonly changed: boolean;
  readonly body: string;
  readonly lastModified: number;
  readonly status: number;
  readonly latencyMs: number;
}

export interface PublishOptions {
  readonly lastModified: number;
  readonly force: boolean;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
}

export interface PublishResult {
  readonly lastModified: number;
  readonly status: number;
  readonly latencyMs: number;
  readonly bytes: number;
}

export interface VerifyResult {
  readonly matches: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly bytes: number;
  readonly status: number;
  readonly latencyMs: number;
}
