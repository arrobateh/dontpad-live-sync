import { randomUUID } from 'node:crypto';
import {
  ConflictError,
  RateLimitedError,
  SensitiveDocumentError,
  TimeoutError,
} from '../../domain/errors';
import { createDocumentSnapshot } from '../../domain/entities/document-snapshot';
import { SyncSession } from '../../domain/entities/sync-session';
import { SyncStateMachine } from '../../domain/entities/sync-state-machine';
import type {
  ConflictPolicy,
  DocumentSnapshot,
  PinnedDocumentRef,
  SyncState,
} from '../../domain/types/sync';
import type { ValidatedTarget } from '../../domain/types/target';
import type { Clock, TimerHandle } from '../../ports/clock';
import { systemClock } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { PrivacyGuard } from '../../ports/privacy-guard';
import type { PublishingProvider } from '../../ports/publishing-provider';
import { ContentDeduplicator } from './deduplicator';
import { RetryPolicy } from './retry-policy';
import { SyncScheduler } from './sync-scheduler';

export interface SyncEngineDependencies {
  readonly provider: PublishingProvider;
  readonly privacyGuard: PrivacyGuard;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly scheduler?: {
    readonly debounceMs?: number;
    readonly minIntervalMs?: number;
    readonly maxWaitMs?: number;
  };
  readonly retryPolicy?: RetryPolicy;
  readonly sessionIdFactory?: () => string;
}

const silentLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} };

export class SyncEngine {
  readonly stateMachine = new SyncStateMachine();
  session: SyncSession | null = null;
  private readonly provider: PublishingProvider;
  private readonly privacyGuard: PrivacyGuard;
  private readonly clock: Clock;
  private readonly logger: Logger;
  private readonly retryPolicy: RetryPolicy;
  private readonly sessionIdFactory: () => string;
  private schedulerOptions: SyncEngineDependencies['scheduler'];
  private scheduler: SyncScheduler;
  private activeSessionId: string | null = null;
  private controller: AbortController | null = null;
  private latestSnapshot: DocumentSnapshot | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = true;
  private lastFlushAt = Number.NEGATIVE_INFINITY;
  private minIntervalMs: number;
  private retryNeedsReconciliation = false;
  private forceOverwriteInProgress = false;
  private forceWait: { timer: TimerHandle; resolve: () => void } | null = null;
  private overwriteConfirmationRequired = false;

  constructor(dependencies: SyncEngineDependencies) {
    this.provider = dependencies.provider;
    this.privacyGuard = dependencies.privacyGuard;
    this.clock = dependencies.clock ?? systemClock;
    this.logger = dependencies.logger ?? silentLogger;
    this.retryPolicy = dependencies.retryPolicy ?? new RetryPolicy();
    this.sessionIdFactory = dependencies.sessionIdFactory ?? randomUUID;
    this.schedulerOptions = dependencies.scheduler;
    this.minIntervalMs = Math.max(5500, dependencies.scheduler?.minIntervalMs ?? 10000);
    this.scheduler = this.createScheduler();
  }

  async start(params: {
    target: ValidatedTarget;
    document: PinnedDocumentRef;
    initialContent: string;
    initialVersion: number;
    allowOverwriteExisting?: boolean;
  }): Promise<{
    status: 'started' | 'needs_confirmation' | 'cancelled';
    remoteHasContent?: boolean;
  }> {
    if (this.stateMachine.state !== 'IDLE') {
      throw new Error(`Não é possível iniciar uma sessão no estado ${this.stateMachine.state}.`);
    }
    const local = createDocumentSnapshot({
      documentUri: params.document.uri,
      content: params.initialContent,
      version: params.initialVersion,
      capturedAt: this.clock.now(),
    });
    const privacy = this.privacyGuard.check(local);
    if (!privacy.allowed) {
      this.abortCurrentRequest();
      this.scheduler.cancel();
      this.transition('BLOCKED', 'privacy_guard');
      this.scheduler.setState('BLOCKED');
      throw new SensitiveDocumentError(
        'O documento foi bloqueado pela verificação de privacidade.',
      );
    }

    this.resetForStart();
    const sessionId = this.sessionIdFactory();
    this.activeSessionId = sessionId;
    this.session = new SyncSession({
      sessionId,
      target: params.target,
      pinnedDocument: params.document,
      startedAt: this.clock.now(),
    });
    this.latestSnapshot = local;
    this.transition('STARTING', 'session_start');
    const requestController = new AbortController();
    this.controller = requestController;
    const startedSession = sessionId;
    try {
      const remote = await this.provider.read(params.target, {
        lastModified: 0,
        signal: requestController.signal,
      });
      if (!this.isCurrent(startedSession) || requestController.signal.aborted)
        return { status: 'cancelled' };
      const remoteContent = remote.body.replace(/\r\n?/g, '\n');
      if (
        remoteContent !== '' &&
        remoteContent !== local.content &&
        !params.allowOverwriteExisting
      ) {
        this.session.recordRemoteRead(remote.lastModified);
        this.overwriteConfirmationRequired = true;
        this.transition('CONFLICT', 'bootstrap_existing_content');
        this.scheduler.setState('CONFLICT');
        return { status: 'needs_confirmation', remoteHasContent: true };
      }
      this.session.markBootstrapped(remote.lastModified);
      this.transition('CONNECTED', 'bootstrap_complete');
      this.scheduler.setState('CONNECTED');
      if (remoteContent === local.content) {
        this.session.recordRemoteMatch(local.sha256);
      } else {
        this.scheduler.schedule(local);
      }
      return { status: 'started' };
    } catch (error) {
      if (
        !this.isCurrent(startedSession) ||
        requestController.signal.aborted ||
        this.isAbort(error)
      )
        return { status: 'cancelled' };
      this.handleError(error, local, startedSession);
      throw error;
    } finally {
      if (this.controller === requestController) this.controller = null;
    }
  }

  handleDocumentChange(uri: string, content: string, version: number): void {
    const session = this.session;
    if (!session || this.stopped || !session.isAuthorizedDocument(uri)) return;
    const snapshot = createDocumentSnapshot({
      documentUri: uri,
      content,
      version,
      capturedAt: this.clock.now(),
    });
    const result = this.privacyGuard.check(snapshot);
    if (!result.allowed) {
      this.abortCurrentRequest();
      this.clearRetryTimer();
      this.retryNeedsReconciliation = false;
      this.scheduler.cancel();
      this.transition('BLOCKED', 'privacy_guard');
      this.scheduler.setState('BLOCKED');
      return;
    }
    this.latestSnapshot = snapshot;
    if (this.retryTimer !== null) return;
    if (
      this.stateMachine.state === 'PAUSED' ||
      this.stateMachine.state === 'CONFLICT' ||
      this.stateMachine.state === 'RATE_LIMITED'
    )
      return;
    if (this.stateMachine.state !== 'PENDING') this.transition('PENDING', 'document_changed');
    this.scheduler.setState('PENDING');
    this.scheduler.schedule(snapshot);
  }

  syncNow(): void {
    const snapshot = this.latestSnapshot;
    if (!snapshot || !this.session || !this.session.bootstrapped || this.stopped) return;
    const result = this.privacyGuard.check(snapshot);
    if (!result.allowed) {
      this.abortCurrentRequest();
      this.clearRetryTimer();
      this.retryNeedsReconciliation = false;
      this.transition('BLOCKED', 'privacy_guard');
      this.scheduler.setState('BLOCKED');
      return;
    }
    if (this.session.lastSyncedHash && this.session.lastSyncedHash === snapshot.sha256) return;
    if (
      this.stateMachine.state === 'PAUSED' ||
      this.stateMachine.state === 'CONFLICT' ||
      this.stateMachine.state === 'RATE_LIMITED' ||
      this.stateMachine.state === 'BLOCKED'
    )
      return;
    if (this.stateMachine.state !== 'PENDING') this.transition('PENDING', 'sync_now');
    this.scheduler.setState('PENDING');
    this.scheduler.schedule(snapshot);
    this.scheduler.triggerNow();
  }

  pause(): void {
    if (this.stopped || this.stateMachine.state === 'PAUSED') return;
    this.abortCurrentRequest();
    this.clearRetryTimer();
    this.transition('PAUSED', 'user_pause');
    this.scheduler.setState('PAUSED');
  }

  resume(): void {
    if (this.stateMachine.state !== 'PAUSED' || !this.session || this.stopped) return;
    const next: SyncState =
      this.latestSnapshot && this.latestSnapshot.sha256 !== this.session.lastSyncedHash
        ? 'PENDING'
        : 'CONNECTED';
    this.transition(next, 'user_resume');
    this.scheduler.setState(next);
    if (next === 'PENDING' && this.latestSnapshot) {
      if (this.retryNeedsReconciliation) void this.runRetry(this.session.id, this.latestSnapshot);
      else this.scheduler.schedule(this.latestSnapshot);
    }
  }

  updateSchedulerOptions(options: {
    debounceMs: number;
    minIntervalMs: number;
    maxWaitMs: number;
  }): void {
    this.schedulerOptions = { ...options };
    this.minIntervalMs = Math.max(5500, options.minIntervalMs);
    this.scheduler.updateOptions(options);
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.activeSessionId = null;
    this.abortCurrentRequest();
    if (this.forceWait !== null) {
      this.clock.clearTimeout(this.forceWait.timer);
      const finishWait = this.forceWait.resolve;
      this.forceWait = null;
      finishWait();
    }
    this.clearRetryTimer();
    this.retryNeedsReconciliation = false;
    this.scheduler.dispose();
    if (this.stateMachine.state !== 'STOPPING') this.transition('STOPPING', 'user_stop');
    this.transition('IDLE', 'stop_complete');
    this.session = null;
    this.latestSnapshot = null;
    this.scheduler = this.createScheduler();
  }

  async forceOverwriteOnce(): Promise<void> {
    const session = this.session;
    if (
      !session ||
      !this.latestSnapshot ||
      this.stateMachine.state !== 'CONFLICT' ||
      this.stopped ||
      this.forceOverwriteInProgress
    ) {
      throw new Error('forceOverwriteOnce só está disponível em estado CONFLICT.');
    }
    if (!session.bootstrapped && !this.overwriteConfirmationRequired) {
      throw new Error('A sobrescrita exige um bootstrap remoto concluído.');
    }

    this.forceOverwriteInProgress = true;
    const sessionId = session.id;
    try {
      await this.waitForMinInterval();
      if (!this.isCurrent(sessionId) || this.stateMachine.state !== 'CONFLICT') return;
      const snapshot = this.latestSnapshot;
      if (!snapshot || !this.privacyGuard.check(snapshot).allowed) {
        this.abortCurrentRequest();
        this.scheduler.cancel();
        this.transition('BLOCKED', 'privacy_guard');
        this.scheduler.setState('BLOCKED');
        throw new SensitiveDocumentError(
          'O documento foi bloqueado pela verificação de privacidade.',
        );
      }
      if (!session.bootstrapped) session.markBootstrapped(session.lastModified);
      this.transition('SYNCING', 'one_click_force_overwrite');
      this.scheduler.setState('SYNCING');
      const requestController = new AbortController();
      this.controller = requestController;
      this.lastFlushAt = this.clock.now();
      try {
        const result = await this.provider.publish(session.target, snapshot.content, {
          lastModified: session.lastModified,
          force: true,
          languageId: session.pinnedDocument.languageId,
          signal: requestController.signal,
        });
        if (!this.isCurrent(sessionId) || requestController.signal.aborted) return;
        session.recordPublished(result.lastModified, snapshot.sha256, this.clock.now());
        this.overwriteConfirmationRequired = false;
        const nextState = this.latestSnapshot?.sha256 === snapshot.sha256 ? 'SYNCED' : 'PENDING';
        this.transition(nextState, 'force_overwrite_complete');
        this.scheduler.setState(nextState);
        if (nextState === 'PENDING' && this.latestSnapshot)
          this.scheduler.schedule(this.latestSnapshot);
      } catch (error) {
        if (!this.isCurrent(sessionId) || requestController.signal.aborted || this.isAbort(error))
          return;
        this.handleError(error, snapshot, sessionId, true);
        throw error;
      } finally {
        if (this.controller === requestController) this.controller = null;
      }
    } finally {
      this.forceOverwriteInProgress = false;
    }
  }

  setConflictPolicy(policy: ConflictPolicy): void {
    if (!this.session) throw new Error('Não há sessão ativa.');
    if (policy === 'instructor_override') this.session.enableInstructorOverride();
    else this.session.setSafePolicy();
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) this.clock.clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private async waitForMinInterval(): Promise<void> {
    const wait = this.lastFlushAt + this.minIntervalMs - this.clock.now();
    if (wait <= 0) return;
    await new Promise<void>((resolve) => {
      const timer = this.clock.setTimeout(() => {
        this.forceWait = null;
        resolve();
      }, wait);
      this.forceWait = { timer, resolve };
    });
  }

  private createScheduler(): SyncScheduler {
    return new SyncScheduler({
      ...this.schedulerOptions,
      clock: this.clock,
      getLastFlushAt: () => this.lastFlushAt,
      onFlushStart: (timestamp) => {
        this.lastFlushAt = timestamp;
      },
      onFlush: (snapshot) => this.flush(snapshot),
    });
  }

  private resetForStart(): void {
    if (this.stateMachine.state !== 'IDLE') {
      if (this.stateMachine.state !== 'STOPPING') this.transition('STOPPING', 'replace_session');
      this.transition('IDLE', 'replace_session_complete');
    }
    this.stopped = false;
    this.attempt = 0;
    this.retryNeedsReconciliation = false;
    this.overwriteConfirmationRequired = false;
    this.scheduler.dispose();
    this.scheduler = this.createScheduler();
  }

  private async flush(snapshot: DocumentSnapshot): Promise<void> {
    const session = this.session;
    const sessionId = this.activeSessionId;
    if (!session || !sessionId || !session.bootstrapped || this.stopped) return;
    if (!this.privacyGuard.check(snapshot).allowed) {
      this.transition('BLOCKED', 'privacy_guard');
      this.scheduler.setState('BLOCKED');
      return;
    }
    if (new ContentDeduplicator().isDuplicate(snapshot, session.lastSyncedHash)) {
      if (this.stateMachine.state === 'PENDING') this.transition('SYNCED', 'duplicate_content');
      return;
    }
    if (this.stateMachine.state !== 'SYNCING') this.transition('SYNCING', 'publish_start');
    const requestController = new AbortController();
    this.controller = requestController;
    try {
      const result = await this.provider.publish(session.target, snapshot.content, {
        lastModified: session.lastModified,
        force: session.conflictPolicy === 'instructor_override',
        languageId: session.pinnedDocument.languageId,
        signal: requestController.signal,
      });
      if (!this.isCurrent(sessionId) || requestController.signal.aborted) return;
      session.recordPublished(result.lastModified, snapshot.sha256, this.clock.now());
      this.attempt = 0;
      const nextState = this.latestSnapshot?.sha256 === snapshot.sha256 ? 'SYNCED' : 'PENDING';
      this.transition(nextState, 'publish_complete');
      this.scheduler.setState(nextState);
    } catch (error) {
      if (!this.isCurrent(sessionId) || requestController.signal.aborted || this.isAbort(error))
        return;
      this.handleError(error, snapshot, sessionId, true);
    }
  }

  private handleError(
    error: unknown,
    snapshot: DocumentSnapshot,
    sessionId: string,
    publishFailed = false,
  ): void {
    const decision = this.retryPolicy.decide(error, this.attempt + 1);
    if (decision.shouldRetry) {
      this.attempt += 1;
      this.retryNeedsReconciliation = publishFailed && error instanceof TimeoutError;
      this.transition(decision.targetState, 'transient_publish_error');
      this.scheduler.setState(decision.targetState);
      this.retryTimer = this.clock.setTimeout(() => {
        void this.runRetry(sessionId, snapshot);
      }, decision.delayMs);
      this.logger.warn('Falha transitória de sincronização; nova tentativa agendada.', {
        attempt: this.attempt,
      });
      return;
    }
    this.transition(decision.targetState, 'publish_rejected');
    this.scheduler.setState(decision.targetState);
    if (
      error instanceof RateLimitedError ||
      error instanceof ConflictError ||
      error instanceof SensitiveDocumentError
    ) {
      this.logger.warn('Sincronização suspensa por uma condição não repetível.', {
        state: decision.targetState,
      });
    } else {
      this.logger.error('Sincronização interrompida após erro.', { state: decision.targetState });
    }
  }

  private async runRetry(sessionId: string, fallbackSnapshot: DocumentSnapshot): Promise<void> {
    if (!this.isCurrent(sessionId)) return;
    this.retryTimer = null;
    const session = this.session;
    if (!session) return;

    if (this.retryNeedsReconciliation) {
      const requestController = new AbortController();
      this.controller = requestController;
      try {
        const remote = await this.provider.read(session.target, {
          lastModified: 0,
          signal: requestController.signal,
        });
        if (!this.isCurrent(sessionId) || requestController.signal.aborted) return;
        this.retryNeedsReconciliation = false;
        session.recordRemoteRead(remote.lastModified);
        const remoteContent = remote.body.replace(/\r\n?/g, '\n');
        const latest = this.latestSnapshot ?? fallbackSnapshot;
        if (remoteContent === latest.content) {
          session.recordRemoteMatch(latest.sha256);
          this.attempt = 0;
          this.transition('SYNCED', 'timeout_reconciled_remote_match');
          this.scheduler.setState('SYNCED');
          return;
        }
      } catch (error) {
        if (!this.isCurrent(sessionId) || requestController.signal.aborted || this.isAbort(error))
          return;
        this.handleError(error, this.latestSnapshot ?? fallbackSnapshot, sessionId);
        if (this.retryTimer !== null) this.retryNeedsReconciliation = true;
        return;
      } finally {
        if (this.controller === requestController) this.controller = null;
      }
    }

    if (!this.isCurrent(sessionId)) return;
    const latest = this.latestSnapshot ?? fallbackSnapshot;
    this.transition('PENDING', 'retry_due');
    this.scheduler.setState('PENDING');
    this.scheduler.schedule(latest);
    this.scheduler.triggerNow();
  }

  private transition(next: SyncState, reason: string): void {
    const current = this.stateMachine.state;
    if (current === next) return;
    this.stateMachine.transition(next, reason);
    this.logger.debug('Estado de sincronização atualizado.', { from: current, to: next });
  }

  private isCurrent(sessionId: string): boolean {
    return this.activeSessionId === sessionId && !this.stopped;
  }

  private abortCurrentRequest(): void {
    this.controller?.abort();
    this.controller = null;
  }

  private isAbort(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
  }
}
