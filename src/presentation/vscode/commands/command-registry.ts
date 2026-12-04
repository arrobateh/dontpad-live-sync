import { createHash } from 'node:crypto';
import * as vscode from 'vscode';
import type { SyncEngine } from '../../../application/services/sync-engine';
import type { ExtensionConfig } from '../../../domain/types/config';
import type { ConflictPolicy } from '../../../domain/types/sync';
import type { TargetInput } from '../../../domain/types/target';
import type { PublishingProvider } from '../../../ports/publishing-provider';
import type { ConfigurationStore } from '../../../ports/configuration-store';
import { messages } from '../i18n/messages';
import type { NotificationController } from '../ui/notification-controller';

const FIRST_POST_CONFIRMED_KEY = 'dontpadLiveSync.firstPostConfirmed';
const LEGACY_LAST_STARTED_TARGET_KEY = 'dontpadLiveSync.lastStartedTarget';
const LAST_STARTED_TARGET_HASH_KEY = 'dontpadLiveSync.lastStartedTargetHash';
const LAST_STARTED_AT_KEY = 'dontpadLiveSync.lastStartedAt';
const COOLDOWN_MS = 10 * 60 * 1000;

interface CommandRegistryDependencies {
  readonly context: vscode.ExtensionContext;
  readonly engine: SyncEngine;
  readonly settings: ConfigurationStore;
  readonly provider: PublishingProvider;
  readonly notifications: NotificationController;
  readonly output: vscode.OutputChannel;
}

interface TargetPresetQuickPickItem extends vscode.QuickPickItem {
  readonly target: TargetInput;
}

export class CommandRegistry implements vscode.Disposable {
  private readonly dependencies: CommandRegistryDependencies;
  private readonly subscriptions: vscode.Disposable[] = [];
  private busy = false;

  constructor(dependencies: CommandRegistryDependencies) {
    this.dependencies = dependencies;
    this.register('dontpadLiveSync.setTarget', () => this.setTarget());
    this.register('dontpadLiveSync.start', () => this.start());
    this.register('dontpadLiveSync.stop', () => this.stop());
    this.register('dontpadLiveSync.pause', () => this.pause());
    this.register('dontpadLiveSync.resume', () => this.resume());
    this.register('dontpadLiveSync.syncNow', () => this.syncNow());
    this.register('dontpadLiveSync.changeDocument', () => this.changeDocument());
    this.register('dontpadLiveSync.copyLink', () => this.copyLink());
    this.register('dontpadLiveSync.openPage', () => this.openPage());
    this.register('dontpadLiveSync.showStatus', () => this.showStatus());
    this.register('dontpadLiveSync.showLogs', () => this.showLogs());
    this.register('dontpadLiveSync.reset', () => this.reset());
  }

  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
  }

  async setTarget(): Promise<boolean> {
    return this.runExclusive(() => this.setTargetUnlocked(), false);
  }

  private async setTargetUnlocked(): Promise<boolean> {
    const { provider, settings, notifications } = this.dependencies;
    const presets = provider.getEndpointPresets();
    const choices: TargetPresetQuickPickItem[] = presets.map((preset) => ({
      label: preset.label,
      description: preset.isDefault ? messages.defaultEndpoint() : messages.alternativeEndpoint(),
      detail: preset.baseUrl,
      target: { baseUrl: preset.baseUrl, pagePath: '' },
    }));
    const selected = await vscode.window.showQuickPick(choices, {
      placeHolder: messages.chooseEndpoint(),
      title: messages.commandSetTarget(),
    });
    if (!selected) return false;

    const input = await vscode.window.showInputBox({
      value: settings.getTargetInput().pagePath,
      valueSelection: [0, settings.getTargetInput().pagePath.length],
      placeHolder: messages.targetPathPlaceholder(),
      prompt: messages.targetPathPrompt(selected.target.baseUrl),
      validateInput: (pagePath) => {
        try {
          provider.validateTarget({ baseUrl: selected.target.baseUrl, pagePath });
          return undefined;
        } catch (error) {
          return messages.invalidTarget(error instanceof Error ? error.message : '');
        }
      },
    });
    if (input === undefined) return false;

    const targetInput = { baseUrl: selected.target.baseUrl, pagePath: input };
    try {
      provider.validateTarget(targetInput);
    } catch (error) {
      this.dependencies.notifications.notifyError(
        messages.invalidTarget(error instanceof Error ? error.message : ''),
      );
      return false;
    }

    const current = settings.getTargetInput();
    const changed = current.pagePath !== '' && targetKey(current) !== targetKey(targetInput);
    if (changed && !(await notifications.confirmTargetChange())) return false;
    await settings.saveTarget(targetInput);
    notifications.notifyTargetSaved();
    return true;
  }

  async start(): Promise<void> {
    await this.runExclusive(() => this.startUnlocked(), undefined);
  }

  private async startUnlocked(): Promise<void> {
    const { engine, provider, settings, context, notifications } = this.dependencies;
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      notifications.notifyError(messages.noActiveEditor());
      return;
    }

    let targetInput = settings.getTargetInput();
    if (!targetInput.pagePath) {
      const configured = await this.setTarget();
      if (!configured) return;
      targetInput = settings.getTargetInput();
    }
    if (!targetInput.pagePath) {
      notifications.notifyError(messages.noTarget());
      return;
    }

    let target;
    try {
      target = provider.validateTarget(targetInput);
    } catch (error) {
      notifications.notifyError(
        messages.invalidTarget(error instanceof Error ? error.message : ''),
      );
      return;
    }

    const targetIdentity = targetKey(targetInput);
    const targetHash = createHash('sha256').update(targetIdentity).digest('hex');
    await context.globalState.update(LEGACY_LAST_STARTED_TARGET_KEY, undefined);
    const lastTargetHash = context.globalState.get<string>(LAST_STARTED_TARGET_HASH_KEY);
    const lastStartedAt = context.globalState.get<number>(LAST_STARTED_AT_KEY, 0);
    if (lastTargetHash !== undefined && lastTargetHash !== targetHash) {
      const remainingMs = COOLDOWN_MS - (Date.now() - lastStartedAt);
      if (remainingMs > 0) {
        notifications.notifyError(messages.cooldownActive(Math.ceil(remainingMs / 60000)));
        return;
      }
    }

    if (!context.globalState.get<boolean>(FIRST_POST_CONFIRMED_KEY, false)) {
      if (!(await notifications.confirmFirstPost())) return;
      await context.globalState.update(FIRST_POST_CONFIRMED_KEY, true);
    }

    const pinnedDocument = {
      uri: editor.document.uri.toString(),
      languageId: editor.document.languageId,
    };
    const startParams = {
      target,
      document: pinnedDocument,
      initialContent: editor.document.getText(),
      initialVersion: editor.document.version,
    };

    try {
      let result = await engine.start(startParams);
      if (result.status === 'needs_confirmation') {
        if (!(await notifications.confirmRemoteOverwrite())) {
          engine.stop();
          return;
        }
        engine.stop();
        result = await engine.start({ ...startParams, allowOverwriteExisting: true });
      }
      if (result.status === 'started') {
        await context.globalState.update(LAST_STARTED_TARGET_HASH_KEY, targetHash);
        await context.globalState.update(LAST_STARTED_AT_KEY, Date.now());
      }
    } catch (error) {
      this.dependencies.output.appendLine(
        `ERROR ${error instanceof Error ? error.name : 'UnknownError'}: startup failed; details omitted for privacy.`,
      );
      notifications.notifyOperationFailed();
    }
  }

  stop(): void {
    this.dependencies.engine.stop();
    void vscode.window.showInformationMessage(messages.stopped());
  }

  pause(): void {
    this.dependencies.engine.pause();
    void vscode.window.showInformationMessage(messages.paused());
  }

  resume(): void {
    this.dependencies.engine.resume();
    void vscode.window.showInformationMessage(messages.resumed());
  }

  syncNow(): void {
    this.dependencies.engine.syncNow();
    void vscode.window.showInformationMessage(messages.syncedNow());
  }

  async changeDocument(): Promise<void> {
    await this.runExclusive(async () => {
      if (!vscode.window.activeTextEditor) {
        this.dependencies.notifications.notifyError(messages.noActiveEditor());
        return;
      }
      this.dependencies.engine.stop();
      await this.startUnlocked();
    }, undefined);
  }

  async copyLink(): Promise<void> {
    const targetInput = this.dependencies.settings.getTargetInput();
    if (!targetInput.pagePath) {
      this.dependencies.notifications.notifyError(messages.targetMissing());
      return;
    }
    try {
      const target = this.dependencies.provider.validateTarget(targetInput);
      await vscode.env.clipboard.writeText(target.canonicalUrl);
      void vscode.window.showInformationMessage(messages.copied());
    } catch {
      this.dependencies.notifications.notifyError(messages.operationFailed());
    }
  }

  async openPage(): Promise<void> {
    const targetInput = this.dependencies.settings.getTargetInput();
    if (!targetInput.pagePath) {
      this.dependencies.notifications.notifyError(messages.targetMissing());
      return;
    }
    try {
      const target = this.dependencies.provider.validateTarget(targetInput);
      await vscode.env.openExternal(vscode.Uri.parse(target.canonicalUrl));
    } catch {
      this.dependencies.notifications.notifyError(messages.operationFailed());
    }
  }

  async showStatus(): Promise<void> {
    const { engine } = this.dependencies;
    const state = engine.stateMachine.state;
    const options: Array<{ label: string; action: () => void | Promise<void> }> = [];
    if (state === 'CONFLICT') {
      options.push({
        label: messages.stateActionForce(),
        action: () => engine.forceOverwriteOnce(),
      });
      options.push({
        label: messages.stateActionSafe(),
        action: () => {
          engine.setConflictPolicy('safe');
          void vscode.window.showInformationMessage(messages.safePolicyEnabled());
        },
      });
    }
    if (engine.session?.bootstrapped) {
      const enabling = engine.session.conflictPolicy !== 'instructor_override';
      options.push({
        label: enabling ? messages.stateActionOverride() : messages.stateActionSafe(),
        action: () => {
          const policy: ConflictPolicy = enabling ? 'instructor_override' : 'safe';
          engine.setConflictPolicy(policy);
          void vscode.window.showInformationMessage(
            enabling ? messages.overrideEnabled() : messages.safePolicyEnabled(),
          );
        },
      });
    }
    if (state === 'PAUSED')
      options.push({ label: messages.commandResume(), action: () => engine.resume() });
    else if (!['IDLE', 'STOPPING'].includes(state))
      options.push({ label: messages.commandPause(), action: () => engine.pause() });
    if (['CONNECTED', 'PENDING', 'SYNCED'].includes(state))
      options.push({ label: messages.commandSyncNow(), action: () => engine.syncNow() });

    const visibleState = messages.stateLabel(state);
    const stateItem = {
      label: messages.openStatus(visibleState),
      description: messages.commandShowStatus(),
    };
    const selected = await vscode.window.showQuickPick([stateItem, ...options], {
      title: messages.commandShowStatus(),
      placeHolder: messages.openStatus(visibleState),
    });
    const action = options.find((option) => option.label === selected?.label);
    if (action) await action.action();
  }

  showLogs(): void {
    this.dependencies.output.show(true);
  }

  async reset(): Promise<void> {
    await this.runExclusive(async () => {
      const { engine, settings, context } = this.dependencies;
      engine.stop();
      await settings.saveLocalTargetPath('');
      await context.globalState.update(FIRST_POST_CONFIRMED_KEY, undefined);
      await context.globalState.update(LEGACY_LAST_STARTED_TARGET_KEY, undefined);
      await context.globalState.update(LAST_STARTED_TARGET_HASH_KEY, undefined);
      await context.globalState.update(LAST_STARTED_AT_KEY, undefined);
      void vscode.window.showInformationMessage(messages.resetComplete());
    }, undefined);
  }

  private async runExclusive<T>(operation: () => Promise<T>, busyResult: T): Promise<T> {
    if (this.busy) return busyResult;
    this.busy = true;
    try {
      return await operation();
    } finally {
      this.busy = false;
    }
  }

  private register(id: string, handler: () => unknown): void {
    this.subscriptions.push(vscode.commands.registerCommand(id, handler));
  }
}

function targetKey(input: TargetInput | ExtensionConfig): string {
  if ('targetBaseUrl' in input) return `${input.targetBaseUrl}\n${input.targetPath}`;
  return `${input.baseUrl}\n${input.pagePath}`;
}
