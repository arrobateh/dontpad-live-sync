import type { DocumentSnapshot } from '../domain/types/sync';

export interface PrivacyCheckResult {
  readonly allowed: boolean;
  readonly reasons: readonly string[];
}

export interface PrivacyGuard {
  check(snapshot: DocumentSnapshot): PrivacyCheckResult;
}
