import type { DocumentSnapshot } from '../domain/types/sync';

export interface PrivacyFinding {
  readonly ruleId: string;
  readonly category: string;
  readonly line: number;
}

export interface PrivacyCheckResult {
  readonly allowed: boolean;
  readonly reasonCode?: string;
  readonly message?: string;
  readonly findings?: readonly PrivacyFinding[];
}

export interface PrivacyGuard {
  check(snapshot: DocumentSnapshot): PrivacyCheckResult;
}
