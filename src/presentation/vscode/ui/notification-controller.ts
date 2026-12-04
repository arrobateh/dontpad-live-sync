import * as vscode from 'vscode';
import type { SyncStateMachine } from '../../../domain/entities/sync-state-machine';
import type { SyncState } from '../../../domain/types/sync';
import { messages } from '../i18n/messages';

export class NotificationController implements vscode.Disposable {
  private readonly removeTransitionListener?: () => void;
  private forceOverwrite?: () => Promise<void>;

  constructor(stateMachine?: SyncStateMachine, onForceOverwrite?: () => Promise<void>) {
    this.forceOverwrite = onForceOverwrite;
    if (stateMachine) {
      this.removeTransitionListener = stateMachine.onTransition((_previous, next, reason) =>
        this.onStateChanged(next, reason),
      );
    }
  }

  setForceOverwriteHandler(handler: () => Promise<void>): void {
    this.forceOverwrite = handler;
  }

  async confirmFirstPost(): Promise<boolean> {
    const choice = await vscode.window.showWarningMessage(
      messages.publicPostWarning(),
      { modal: true, detail: messages.publicPostTitle() },
      messages.continue(),
      messages.cancel(),
    );
    return choice === messages.continue();
  }

  async confirmTargetChange(): Promise<boolean> {
    const choice = await vscode.window.showWarningMessage(
      messages.targetChangeWarning(),
      { modal: true, detail: messages.targetChangeCooldown() },
      messages.continue(),
      messages.cancel(),
    );
    return choice === messages.continue();
  }

  async confirmRemoteOverwrite(): Promise<boolean> {
    const choice = await vscode.window.showWarningMessage(
      messages.remoteOverwriteWarning(),
      { modal: true, detail: messages.remoteOverwriteTitle() },
      messages.overwrite(),
      messages.cancel(),
    );
    return choice === messages.overwrite();
  }

  notifyPinnedDocumentClosed(): void {
    void vscode.window.showWarningMessage(messages.pinnedDocumentClosed());
  }

  notifyTargetSaved(): void {
    void vscode.window.showInformationMessage(messages.targetSaved());
  }

  notifyOperationFailed(): void {
    void vscode.window.showErrorMessage(messages.operationFailed());
  }

  notifyError(message: string): void {
    void vscode.window.showErrorMessage(message);
  }

  async notifyRateLimited(): Promise<void> {
    await vscode.window.showWarningMessage(messages.rateLimited());
  }

  async notifyBlocked(): Promise<void> {
    await vscode.window.showWarningMessage(messages.blocked());
  }

  dispose(): void {
    this.removeTransitionListener?.();
    this.forceOverwrite = undefined;
  }

  private onStateChanged(state: SyncState, reason: string): void {
    if (state === 'CONFLICT' && reason !== 'bootstrap_existing_content') {
      void vscode.window
        .showWarningMessage(messages.conflict(), messages.forceOverwrite())
        .then((choice) => {
          if (choice === messages.forceOverwrite()) void this.runForceOverwrite();
        });
    } else if (state === 'RATE_LIMITED') {
      void this.notifyRateLimited();
    } else if (state === 'BLOCKED') {
      void this.notifyBlocked();
    }
  }

  private async runForceOverwrite(): Promise<void> {
    try {
      await this.forceOverwrite?.();
    } catch {
      this.notifyOperationFailed();
    }
  }
}
