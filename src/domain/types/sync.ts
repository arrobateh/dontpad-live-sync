export type SyncState =
  | 'IDLE'
  | 'STARTING'
  | 'CONNECTED'
  | 'PENDING'
  | 'SYNCING'
  | 'SYNCED'
  | 'PAUSED'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'OFFLINE'
  | 'BLOCKED'
  | 'ERROR'
  | 'STOPPING';

export type ConflictPolicy = 'safe' | 'instructor_override';

export interface DocumentSnapshot {
  readonly uri: string;
  readonly documentUri: string;
  readonly version: number;
  readonly content: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly utf8Bytes: number;
  readonly capturedAt: number;
}

export interface PinnedDocumentRef {
  readonly uri: string;
  readonly languageId: string;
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

export interface ReadOptions {
  readonly lastModified?: number;
  readonly signal?: AbortSignal;
}

export interface PublishOptions {
  readonly lastModified: number;
  readonly force: boolean;
  readonly languageId?: string;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export interface PublishResult {
  readonly lastModified: number;
  readonly status: number;
  readonly latencyMs: number;
  readonly bytes: number;
}

export interface VerifyOptions {
  readonly signal?: AbortSignal;
}

export interface VerifyResult {
  readonly matches: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly bytes: number;
  readonly status: number;
  readonly latencyMs: number;
}
