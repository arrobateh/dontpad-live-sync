import * as vscode from 'vscode';
import type { SyncState } from '../../../domain/types/sync';
import type { SyncStateMachine } from '../../../domain/entities/sync-state-machine';
import { messages } from '../i18n/messages';

const ICONS: Readonly<Record<SyncState, string>> = {
  IDLE: 'circle-slash',
  STARTING: 'sync~spin',
  CONNECTED: 'radio-tower',
  PENDING: 'clock',
  SYNCING: 'cloud-upload~spin',
  SYNCED: 'check',
  PAUSED: 'debug-pause',
  CONFLICT: 'warning',
  RATE_LIMITED: 'hourglass',
  OFFLINE: 'cloud-offline',
  BLOCKED: 'shield',
  ERROR: 'error',
  STOPPING: 'sync~spin',
};

export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private readonly removeTransitionListener?: () => void;

  constructor(stateMachine?: SyncStateMachine) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.item.command = 'dontpadLiveSync.showStatus';
    this.update(stateMachine?.state ?? 'IDLE');
    this.item.show();
    if (stateMachine) {
      this.removeTransitionListener = stateMachine.onTransition((_previous, next) =>
        this.update(next),
      );
    }
  }

  update(state: SyncState): void {
    const description = messages.stateLabel(state);
    this.item.text = '$(' + ICONS[state] + ') Dontpad: ' + description;
    this.item.tooltip = messages.statusTooltip(description);
    this.item.accessibilityInformation = {
      label: messages.statusLabel(description),
      role: 'button',
    };
  }

  dispose(): void {
    this.removeTransitionListener?.();
    this.item.dispose();
  }
}
