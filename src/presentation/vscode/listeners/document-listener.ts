import * as vscode from 'vscode';
import type { SyncEngine } from '../../../application/services/sync-engine';
import type { Disposable } from 'vscode';
import type { NotificationController } from '../ui/notification-controller';

export class DocumentListener implements vscode.Disposable {
  private readonly subscriptions: Disposable[];
  private readonly engine: SyncEngine;
  private readonly notifications: NotificationController;
  private stoppedSessionId: string | undefined;

  constructor(engine: SyncEngine, notifications: NotificationController) {
    this.engine = engine;
    this.notifications = notifications;
    this.subscriptions = [
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.contentChanges.length === 0) return;
        const uri = event.document.uri.toString();
        const session = this.engine.session;
        if (!session || !session.isAuthorizedDocument(uri)) return;
        this.engine.handleDocumentChange(uri, event.document.getText(), event.document.version);
      }),
      vscode.workspace.onDidCloseTextDocument((document) => {
        this.stopIfPinned(document.uri.toString());
      }),
      vscode.workspace.onDidRenameFiles((event) => {
        const session = this.engine.session;
        if (!session) return;
        const pinnedUri = session.pinnedDocument.uri;
        if (
          event.files.some(({ oldUri }) => {
            const oldPath = oldUri.toString().replace(/\/+$/, '');
            return pinnedUri === oldPath || pinnedUri.startsWith(`${oldPath}/`);
          })
        ) {
          this.stopPinnedSession();
        }
      }),
    ];
  }

  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
  }

  private stopIfPinned(uri: string): void {
    const session = this.engine.session;
    if (!session || !session.isAuthorizedDocument(uri)) return;
    this.stopPinnedSession();
  }

  private stopPinnedSession(): void {
    const sessionId = this.engine.session?.id;
    if (!sessionId || this.stoppedSessionId === sessionId) return;
    this.stoppedSessionId = sessionId;
    this.engine.stop();
    this.notifications.notifyPinnedDocumentClosed();
  }
}
