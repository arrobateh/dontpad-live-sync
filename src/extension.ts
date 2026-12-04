import * as vscode from 'vscode';
import { SyncEngine } from './application/services/sync-engine';
import { PrivacyGuardService } from './application/services/privacy-guard';
import { HttpClient } from './infrastructure/http/http-client';
import { SanitizedLogger } from './infrastructure/logging/sanitized-logger';
import { DontpadProvider } from './infrastructure/providers/dontpad/dontpad-provider';
import { LivePadProvider } from './infrastructure/providers/livepad/livepad-provider';
import { ProviderRegistry } from './infrastructure/providers/provider-registry';
import {
  CommandRegistry,
  livepadTokenSecretKey,
} from './presentation/vscode/commands/command-registry';
import { DocumentListener } from './presentation/vscode/listeners/document-listener';
import { messages } from './presentation/vscode/i18n/messages';
import { SettingsController } from './presentation/vscode/settings-controller';
import { NotificationController } from './presentation/vscode/ui/notification-controller';
import { StatusBarController } from './presentation/vscode/ui/status-bar-controller';

let lifecycle: { engine: SyncEngine; disposables: vscode.Disposable[] } | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel(messages.logsTitle());
  const settings = new SettingsController(context);
  const config = settings.getConfig();
  const logger = new SanitizedLogger(config.logLevel, (line) => output.appendLine(line));
  const httpClient = new HttpClient({ timeoutMs: config.requestTimeoutMs });
  const provider = new ProviderRegistry([
    new DontpadProvider({ httpClient }),
    new LivePadProvider({
      httpClient,
      getWriteToken: async (targetKey) =>
        await context.secrets.get(livepadTokenSecretKey(targetKey)),
      saveWriteToken: async (targetKey, token) =>
        await context.secrets.store(livepadTokenSecretKey(targetKey), token),
    }),
  ]);
  const privacyGuard = new PrivacyGuardService({
    maxBytes: config.maxDocumentSizeKB * 1024,
    secretDetection: config.secretDetection,
  });
  const engine = new SyncEngine({
    provider,
    privacyGuard,
    logger,
    scheduler: {
      debounceMs: config.debounceMs,
      minIntervalMs: config.syncIntervalMs,
      maxWaitMs: config.maxWaitMs,
    },
  });
  const statusBar = new StatusBarController(engine.stateMachine);
  const notifications = new NotificationController(engine.stateMachine);
  notifications.setForceOverwriteHandler(() => engine.forceOverwriteOnce());
  const documentListener = new DocumentListener(engine, notifications);
  const commands = new CommandRegistry({
    context,
    engine,
    settings,
    provider,
    notifications,
    output,
  });
  const configurationListener = settings.onChange((updated) => {
    logger.setLevel(updated.logLevel);
    httpClient.setTimeoutMs(updated.requestTimeoutMs);
    privacyGuard.updateOptions({
      maxBytes: updated.maxDocumentSizeKB * 1024,
      secretDetection: updated.secretDetection,
    });
    engine.updateSchedulerOptions({
      debounceMs: updated.debounceMs,
      minIntervalMs: updated.syncIntervalMs,
      maxWaitMs: updated.maxWaitMs,
    });
    logger.info('As configurações Dontpad Live Sync foram atualizadas.');
  });

  const disposables: vscode.Disposable[] = [
    configurationListener,
    commands,
    documentListener,
    notifications,
    statusBar,
    settings,
    output,
  ];
  context.subscriptions.push(...disposables);
  lifecycle = { engine, disposables };
}

export async function deactivate(): Promise<void> {
  const active = lifecycle;
  lifecycle = undefined;
  if (!active) return;
  await Promise.resolve(active.engine.stop());
  for (const disposable of active.disposables) disposable.dispose();
  active.disposables.length = 0;
}
