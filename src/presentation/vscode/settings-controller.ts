import * as vscode from 'vscode';
import type { ExtensionConfig } from '../../domain/types/config';
import { clampExtensionConfig } from '../../domain/types/config';
import type { TargetInput } from '../../domain/types/target';
import type { ConfigurationStore } from '../../ports/configuration-store';

export const LOCAL_TARGET_PATH_KEY = 'dontpadLiveSync.localTargetPath';
export const LOCAL_PROVIDER_ID_KEY = 'dontpadLiveSync.localProviderId';

export class SettingsController implements ConfigurationStore, vscode.Disposable {
  private readonly context: vscode.ExtensionContext;
  private readonly listeners = new Set<(config: ExtensionConfig) => void>();
  private readonly configurationListener: vscode.Disposable;
  private readonly workspaceTrustListener: vscode.Disposable;
  private savingTarget = false;
  private suppressTargetConfigurationChange = false;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.configurationListener = vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('dontpadLiveSync')) return;
      if (
        this.suppressTargetConfigurationChange &&
        event.affectsConfiguration('dontpadLiveSync.targetBaseUrl')
      ) {
        this.suppressTargetConfigurationChange = false;
        return;
      }
      if (this.savingTarget) return;
      this.emitChange();
    });
    this.workspaceTrustListener = vscode.workspace.onDidGrantWorkspaceTrust(() =>
      this.emitChange(),
    );
  }

  getConfig(): ExtensionConfig {
    const configuration = vscode.workspace.getConfiguration('dontpadLiveSync');
    const trusted = vscode.workspace.isTrusted;
    const secretDetection = this.inspectGlobalOrDefault<boolean>(configuration, 'secretDetection');
    const targetBaseUrl = trusted
      ? configuration.get<string>('targetBaseUrl')
      : this.inspectGlobalOrDefault<string>(configuration, 'targetBaseUrl');
    const syncIntervalMs = trusted
      ? configuration.get<number>('syncIntervalMs')
      : this.inspectGlobalOrDefault<number>(configuration, 'syncIntervalMs');

    return clampExtensionConfig({
      provider:
        configuration.get<'livepad' | 'dontpad'>('provider') ??
        this.context.globalState.get<'livepad' | 'dontpad'>(LOCAL_PROVIDER_ID_KEY),
      targetBaseUrl,
      targetPath: this.context.globalState.get<string>(LOCAL_TARGET_PATH_KEY, ''),
      syncIntervalMs,
      debounceMs: configuration.get<number>('debounceMs'),
      maxWaitMs: configuration.get<number>('maxWaitMs'),
      requestTimeoutMs: configuration.get<number>('requestTimeoutMs'),
      maxDocumentSizeKB: configuration.get<number>('maxDocumentSizeKB'),
      secretDetection,
      logLevel: configuration.get<ExtensionConfig['logLevel']>('logLevel'),
    });
  }

  getTargetInput(): TargetInput {
    const config = this.getConfig();
    return { baseUrl: config.targetBaseUrl, pagePath: config.targetPath };
  }

  async saveTarget(input: TargetInput, selectedProvider?: 'livepad' | 'dontpad'): Promise<void> {
    const provider =
      selectedProvider ??
      (input.baseUrl === 'https://dontpad.com/' || input.baseUrl === 'https://www.dontpad.com/'
        ? 'dontpad'
        : 'livepad');
    this.savingTarget = true;
    this.suppressTargetConfigurationChange = this.getConfig().targetBaseUrl !== input.baseUrl;
    try {
      const configuration = vscode.workspace.getConfiguration('dontpadLiveSync');
      await configuration.update('provider', provider, vscode.ConfigurationTarget.Global);
      await configuration.update('targetBaseUrl', input.baseUrl, vscode.ConfigurationTarget.Global);
      await this.context.globalState.update(LOCAL_PROVIDER_ID_KEY, provider);
      await this.context.globalState.update(LOCAL_TARGET_PATH_KEY, input.pagePath);
    } finally {
      this.savingTarget = false;
      this.emitChange();
    }
  }

  async saveLocalTargetPath(path: string): Promise<void> {
    await this.context.globalState.update(LOCAL_TARGET_PATH_KEY, path);
  }

  async saveTargetBaseUrl(baseUrl: string): Promise<void> {
    await vscode.workspace
      .getConfiguration('dontpadLiveSync')
      .update('targetBaseUrl', baseUrl, vscode.ConfigurationTarget.Global);
  }

  onChange(listener: (config: ExtensionConfig) => void): vscode.Disposable {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  dispose(): void {
    this.configurationListener.dispose();
    this.workspaceTrustListener.dispose();
    this.listeners.clear();
  }

  private emitChange(): void {
    const config = this.getConfig();
    for (const listener of this.listeners) listener(config);
  }

  private inspectGlobalOrDefault<T>(
    configuration: vscode.WorkspaceConfiguration,
    key: string,
  ): T | undefined {
    const inspected = configuration.inspect<T>(key);
    return inspected?.globalValue ?? inspected?.defaultValue;
  }
}
