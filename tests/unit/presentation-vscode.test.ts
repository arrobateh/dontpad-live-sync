import { beforeEach, describe, expect, it, vi } from 'vitest';

const vscodeMock = vi.hoisted(() => {
  const state = {
    trusted: true,
    values: {} as Record<string, unknown>,
    globalValues: {} as Record<string, unknown>,
    defaults: {} as Record<string, unknown>,
    globalState: new Map<string, unknown>(),
    commands: new Map<string, (...args: unknown[]) => unknown>(),
    listeners: {
      change: undefined as ((event: unknown) => void) | undefined,
      close: undefined as ((document: unknown) => void) | undefined,
      rename: undefined as ((event: unknown) => void) | undefined,
      configuration: undefined as ((event: unknown) => void) | undefined,
    },
    statusItem: undefined as Record<string, unknown> | undefined,
    outputChannel: undefined as Record<string, unknown> | undefined,
  };
  const disposable = () => ({ dispose: vi.fn() });
  const statusItem = {
    text: '',
    tooltip: '',
    command: '',
    accessibilityInformation: undefined as unknown,
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
  };
  state.statusItem = statusItem;
  const outputChannel = {
    appendLine: vi.fn(),
    show: vi.fn(),
    dispose: vi.fn(),
  };
  state.outputChannel = outputChannel;

  return {
    state,
    disposable,
    l10n: {
      t: vi.fn((message: string, ...args: (string | number)[]) =>
        message.replace(/\{(\d+)\}/g, (_match, index: string) => String(args[Number(index)] ?? '')),
      ),
    },
    ConfigurationTarget: { Global: 1 },
    StatusBarAlignment: { Right: 2 },
    Uri: { parse: vi.fn((value: string) => ({ toString: () => value })) },
    workspace: {
      get isTrusted() {
        return state.trusted;
      },
      getConfiguration: vi.fn(() => ({
        get: (key: string) => state.values[key],
        inspect: (key: string) => ({
          globalValue: state.globalValues[key],
          defaultValue: state.defaults[key],
        }),
        update: vi.fn(async (key: string, value: unknown) => {
          state.globalValues[key] = value;
          state.values[key] = value;
        }),
      })),
      onDidChangeConfiguration: vi.fn((callback: (event: unknown) => void) => {
        state.listeners.configuration = callback;
        return disposable();
      }),
      onDidChangeTextDocument: vi.fn((callback: (event: unknown) => void) => {
        state.listeners.change = callback;
        return disposable();
      }),
      onDidCloseTextDocument: vi.fn((callback: (document: unknown) => void) => {
        state.listeners.close = callback;
        return disposable();
      }),
      onDidRenameFiles: vi.fn((callback: (event: unknown) => void) => {
        state.listeners.rename = callback;
        return disposable();
      }),
    },
    window: {
      activeTextEditor: undefined as unknown,
      createStatusBarItem: vi.fn(() => statusItem),
      createOutputChannel: vi.fn(() => outputChannel),
      showQuickPick: vi.fn(),
      showInputBox: vi.fn(),
      showWarningMessage: vi.fn(),
      showInformationMessage: vi.fn(),
      showErrorMessage: vi.fn(),
    },
    commands: {
      registerCommand: vi.fn((id: string, callback: (...args: unknown[]) => unknown) => {
        state.commands.set(id, callback);
        return disposable();
      }),
    },
    env: {
      clipboard: { writeText: vi.fn() },
      openExternal: vi.fn(),
    },
  };
});

vi.mock('vscode', () => vscodeMock);

import { SyncEngine } from '../../src/application/services/sync-engine';
import { DontpadProvider } from '../../src/infrastructure/providers/dontpad/dontpad-provider';
import { CommandRegistry } from '../../src/presentation/vscode/commands/command-registry';
import { DocumentListener } from '../../src/presentation/vscode/listeners/document-listener';
import {
  LOCAL_TARGET_PATH_KEY,
  SettingsController,
} from '../../src/presentation/vscode/settings-controller';
import { NotificationController } from '../../src/presentation/vscode/ui/notification-controller';
import { StatusBarController } from '../../src/presentation/vscode/ui/status-bar-controller';
import { SyncStateMachine } from '../../src/domain/entities/sync-state-machine';
import { activate, deactivate } from '../../src/extension';

function createContext() {
  return {
    subscriptions: [] as Array<{ dispose(): void }>,
    globalState: {
      get<T>(key: string, defaultValue?: T): T | undefined {
        return (vscodeMock.state.globalState.get(key) as T | undefined) ?? defaultValue;
      },
      async update(key: string, value: unknown): Promise<void> {
        if (value === undefined) vscodeMock.state.globalState.delete(key);
        else vscodeMock.state.globalState.set(key, value);
      },
    },
  };
}

function createEngineMock() {
  return {
    session: null as null | {
      id: string;
      pinnedDocument: { uri: string };
      isAuthorizedDocument(uri: string): boolean;
      bootstrapped?: boolean;
      conflictPolicy?: string;
    },
    stateMachine: { state: 'IDLE' },
    handleDocumentChange: vi.fn(),
    stop: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    syncNow: vi.fn(),
    start: vi.fn(),
    forceOverwriteOnce: vi.fn(),
    setConflictPolicy: vi.fn(),
  };
}

function createSettingsMock(
  initial: { baseUrl: string; pagePath: string } = {
    baseUrl: 'https://dontpad.com/',
    pagePath: '',
  },
) {
  let target = { ...initial };
  return {
    getTargetInput: vi.fn(() => ({ ...target })),
    saveTarget: vi.fn(async (input: { baseUrl: string; pagePath: string }) => {
      target = { ...input };
    }),
    saveLocalTargetPath: vi.fn(async (path: string) => {
      target.pagePath = path;
    }),
    saveTargetBaseUrl: vi.fn(),
    getConfig: vi.fn(),
    onChange: vi.fn(() => ({ dispose: vi.fn() })),
  };
}

function clearMockState(): void {
  vscodeMock.state.trusted = true;
  vscodeMock.state.values = {};
  vscodeMock.state.globalValues = {};
  vscodeMock.state.defaults = {};
  vscodeMock.state.globalState.clear();
  vscodeMock.state.commands.clear();
  vscodeMock.state.listeners.change = undefined;
  vscodeMock.state.listeners.close = undefined;
  vscodeMock.state.listeners.rename = undefined;
  vscodeMock.state.listeners.configuration = undefined;
  vscodeMock.window.activeTextEditor = undefined;
  vi.clearAllMocks();
}

describe('Presentation VS Code', () => {
  beforeEach(() => clearMockState());

  it('configura o destino em dois passos e valida o sufixo antes de salvar', async () => {
    const engine = createEngineMock();
    const settings = createSettingsMock();
    const notifications = {
      confirmTargetChange: vi.fn(async () => true),
      notifyTargetSaved: vi.fn(),
      notifyError: vi.fn(),
    };
    const provider = new DontpadProvider({ httpClient: {} as never });
    const registry = new CommandRegistry({
      context: createContext() as never,
      engine: engine as never,
      settings: settings as never,
      provider,
      notifications: notifications as never,
      output: vscodeMock.state.outputChannel as never,
    });

    vscodeMock.window.showQuickPick.mockImplementationOnce(async (items: unknown[]) => items[0]);
    vscodeMock.window.showInputBox.mockImplementationOnce(
      async (options: { validateInput(value: string): string | undefined }) => {
        expect(options.validateInput('invalid?path')).toBeTruthy();
        expect(options.validateInput('aularesidencia')).toBeUndefined();
        return 'aularesidencia';
      },
    );

    await expect(registry.setTarget()).resolves.toBe(true);
    expect(settings.saveTarget).toHaveBeenCalledWith({
      baseUrl: 'https://dontpad.com/',
      pagePath: 'aularesidencia',
    });
    expect(notifications.notifyTargetSaved).toHaveBeenCalledOnce();
    expect(notifications.confirmTargetChange).not.toHaveBeenCalled();
    registry.dispose();
  });

  it('descarta mudanças de outros documentos e encerra quando o documento fixado fecha', () => {
    const engine = createEngineMock();
    engine.session = {
      id: 'session-1',
      pinnedDocument: { uri: 'file:///workspace/pinned.ts' },
      isAuthorizedDocument: (uri) => uri === 'file:///workspace/pinned.ts',
    };
    const notifications = { notifyPinnedDocumentClosed: vi.fn() };
    const listener = new DocumentListener(engine as never, notifications as never);
    const document = {
      uri: { toString: () => 'file:///workspace/other.ts' },
      getText: vi.fn(() => 'ignored'),
      version: 1,
    };
    vscodeMock.state.listeners.change?.({ document });
    expect(engine.handleDocumentChange).not.toHaveBeenCalled();

    const pinned = {
      uri: { toString: () => 'file:///workspace/pinned.ts' },
      getText: () => 'document contents',
      version: 2,
    };
    vscodeMock.state.listeners.change?.({ document: pinned });
    expect(engine.handleDocumentChange).toHaveBeenCalledWith(
      'file:///workspace/pinned.ts',
      'document contents',
      2,
    );
    vscodeMock.state.listeners.close?.({ uri: pinned.uri });
    expect(engine.stop).toHaveBeenCalledOnce();
    expect(notifications.notifyPinnedDocumentClosed).toHaveBeenCalledOnce();
    listener.dispose();
  });

  it('apresenta estado acessível para estados críticos e descarta o StatusBarItem', () => {
    const controller = new StatusBarController();
    const item = vscodeMock.state.statusItem as {
      text: string;
      tooltip: string;
      accessibilityInformation: { label: string; role: string };
      dispose: ReturnType<typeof vi.fn>;
    };
    const states = ['IDLE', 'SYNCING', 'SYNCED', 'CONFLICT', 'RATE_LIMITED', 'BLOCKED'] as const;
    for (const state of states) {
      controller.update(state);
      expect(item.accessibilityInformation.role).toBe('status');
      expect(item.accessibilityInformation.label).toContain('Dontpad live sync');
      expect(item.text).toContain('$(');
      expect(item.tooltip).not.toContain('document contents');
    }
    controller.dispose();
    expect(item.dispose).toHaveBeenCalledOnce();
  });

  it('não oferece sobrescrita rápida no bootstrap e oferece ação 1-clique em conflito posterior', async () => {
    const bootstrapMachine = new SyncStateMachine('STARTING');
    const bootstrapNotifications = new NotificationController(bootstrapMachine);
    bootstrapMachine.transition('CONFLICT', 'bootstrap_existing_content');
    expect(vscodeMock.window.showWarningMessage).not.toHaveBeenCalled();
    bootstrapNotifications.dispose();

    const publishMachine = new SyncStateMachine('STARTING');
    const forceOverwrite = vi.fn(async () => undefined);
    const notifications = new NotificationController(publishMachine, forceOverwrite);
    vscodeMock.window.showWarningMessage.mockResolvedValueOnce('Overwrite now');
    publishMachine.transition('CONFLICT', 'publish_rejected');
    await Promise.resolve();
    expect(vscodeMock.window.showWarningMessage).toHaveBeenCalledOnce();
    expect(forceOverwrite).toHaveBeenCalledOnce();
    notifications.dispose();
  });

  it('aplica clamp, mantém targetPath em globalState e protege configurações em workspace não confiável', async () => {
    vscodeMock.state.trusted = false;
    vscodeMock.state.values = {
      provider: 'dontpad',
      targetBaseUrl: 'https://www.dontpad.com/',
      syncIntervalMs: 20000,
      debounceMs: 1,
      maxWaitMs: 1,
      requestTimeoutMs: 99999,
      maxDocumentSizeKB: 200,
      secretDetection: false,
      logLevel: 'debug',
    };
    vscodeMock.state.globalValues = {
      targetBaseUrl: 'https://dontpad.com/',
      syncIntervalMs: 6000,
      secretDetection: true,
    };
    vscodeMock.state.defaults = { targetBaseUrl: 'https://dontpad.com/', secretDetection: true };
    const context = createContext();
    const settings = new SettingsController(context as never);
    const config = settings.getConfig();
    expect(config.targetBaseUrl).toBe('https://dontpad.com/');
    expect(config.syncIntervalMs).toBe(6000);
    expect(config.secretDetection).toBe(true);
    expect(config.debounceMs).toBe(200);
    expect(config.maxWaitMs).toBe(5500);
    expect(config.requestTimeoutMs).toBe(30000);
    expect(config.maxDocumentSizeKB).toBe(64);
    await settings.saveTarget({ baseUrl: 'https://www.dontpad.com/', pagePath: 'aularesidencia' });
    expect(context.globalState.get(LOCAL_TARGET_PATH_KEY)).toBe('aularesidencia');
    expect(vscodeMock.workspace.getConfiguration).toHaveBeenCalled();
    settings.dispose();
  });

  it('activate registra os 12 comandos e deactivate encerra engine e todos os recursos', () => {
    const context = createContext();
    const stop = vi.spyOn(SyncEngine.prototype, 'stop');
    activate(context as never);
    expect(vscodeMock.state.commands.size).toBe(12);
    expect([...vscodeMock.state.commands.keys()]).toEqual(
      expect.arrayContaining([
        'dontpadLiveSync.start',
        'dontpadLiveSync.stop',
        'dontpadLiveSync.pause',
        'dontpadLiveSync.resume',
        'dontpadLiveSync.syncNow',
        'dontpadLiveSync.setTarget',
        'dontpadLiveSync.changeDocument',
        'dontpadLiveSync.copyLink',
        'dontpadLiveSync.openPage',
        'dontpadLiveSync.showStatus',
        'dontpadLiveSync.showLogs',
        'dontpadLiveSync.reset',
      ]),
    );
    expect(context.subscriptions.length).toBeGreaterThan(0);
    const disposeSpies = context.subscriptions.map((subscription) =>
      vi.spyOn(subscription, 'dispose'),
    );
    deactivate();
    expect(stop).toHaveBeenCalledOnce();
    expect(disposeSpies.every((dispose) => dispose.mock.calls.length > 0)).toBe(true);
    expect(
      (vscodeMock.state.outputChannel as { dispose: ReturnType<typeof vi.fn> }).dispose,
    ).toHaveBeenCalledOnce();
    stop.mockRestore();
  });
});
