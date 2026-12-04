import { beforeEach, describe, expect, it, vi } from 'vitest';

const vscodeMock = vi.hoisted(() => {
  const state = {
    trusted: true,
    values: {} as Record<string, unknown>,
    globalValues: {} as Record<string, unknown>,
    defaults: {} as Record<string, unknown>,
    globalState: new Map<string, unknown>(),
    secrets: new Map<string, string>(),
    commands: new Map<string, (...args: unknown[]) => unknown>(),
    listeners: {
      change: undefined as ((event: unknown) => void) | undefined,
      close: undefined as ((document: unknown) => void) | undefined,
      rename: undefined as ((event: unknown) => void) | undefined,
      configuration: undefined as ((event: unknown) => void) | undefined,
      trust: undefined as (() => void) | undefined,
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
          state.listeners.configuration?.({
            affectsConfiguration: (section: string) =>
              section === 'dontpadLiveSync' || section === `dontpadLiveSync.${key}`,
          });
        }),
      })),
      onDidChangeConfiguration: vi.fn((callback: (event: unknown) => void) => {
        state.listeners.configuration = callback;
        return disposable();
      }),
      onDidGrantWorkspaceTrust: vi.fn((callback: () => void) => {
        state.listeners.trust = callback;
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
import { HttpClient } from '../../src/infrastructure/http/http-client';
import { SanitizedLogger } from '../../src/infrastructure/logging/sanitized-logger';
import { DontpadProvider } from '../../src/infrastructure/providers/dontpad/dontpad-provider';
import { LivePadProvider } from '../../src/infrastructure/providers/livepad/livepad-provider';
import { ProviderRegistry } from '../../src/infrastructure/providers/provider-registry';
import { PrivacyGuardService } from '../../src/application/services/privacy-guard';
import {
  CommandRegistry,
  livepadTokenSecretKey,
} from '../../src/presentation/vscode/commands/command-registry';
import { DocumentListener } from '../../src/presentation/vscode/listeners/document-listener';
import {
  LOCAL_PROVIDER_ID_KEY,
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
    secrets: {
      get: vi.fn(async (key: string) => vscodeMock.state.secrets.get(key)),
      store: vi.fn(async (key: string, value: string) => {
        vscodeMock.state.secrets.set(key, value);
      }),
      delete: vi.fn(async (key: string) => {
        vscodeMock.state.secrets.delete(key);
      }),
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
  vscodeMock.state.secrets.clear();
  vscodeMock.state.commands.clear();
  vscodeMock.state.listeners.change = undefined;
  vscodeMock.state.listeners.close = undefined;
  vscodeMock.state.listeners.rename = undefined;
  vscodeMock.state.listeners.configuration = undefined;
  vscodeMock.state.listeners.trust = undefined;
  vscodeMock.window.activeTextEditor = undefined;
  vi.clearAllMocks();
}

describe('Presentation VS Code', () => {
  beforeEach(() => clearMockState());

  it('configura LivePad sem solicitar token e valida o sufixo antes de salvar', async () => {
    const engine = createEngineMock();
    const settings = createSettingsMock();
    const notifications = {
      confirmTargetChange: vi.fn(async () => true),
      notifyTargetSaved: vi.fn(),
      notifyError: vi.fn(),
    };
    const provider = new ProviderRegistry([
      new DontpadProvider({ httpClient: {} as never }),
      new LivePadProvider({
        httpClient: {} as never,
        getWriteToken: async () => 'token',
        saveWriteToken: async () => undefined,
      }),
    ]);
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
    expect(settings.saveTarget).toHaveBeenCalledWith(
      { baseUrl: 'https://pad.xuxaserver.live/', pagePath: 'aularesidencia' },
      'livepad',
    );
    expect(vscodeMock.window.showInputBox).toHaveBeenCalledOnce();
    expect(vscodeMock.state.secrets.size).toBe(0);
    expect(notifications.notifyTargetSaved).toHaveBeenCalledOnce();
    expect(notifications.confirmTargetChange).not.toHaveBeenCalled();
    registry.dispose();
  });

  it('regressão BUG-001: start configura um destino vazio sem reentrar na guarda exclusiva', async () => {
    const context = createContext();
    const engine = createEngineMock();
    const settings = createSettingsMock({ baseUrl: 'https://pad.xuxaserver.live/', pagePath: '' });
    const notifications = {
      confirmFirstPost: vi.fn(async () => true),
      confirmTargetChange: vi.fn(async () => true),
      notifyTargetSaved: vi.fn(),
      notifyError: vi.fn(),
      notifyOperationFailed: vi.fn(),
    };
    const provider = new ProviderRegistry([
      new DontpadProvider({ httpClient: {} as never }),
      new LivePadProvider({
        httpClient: {} as never,
        getWriteToken: async () => 'token',
        saveWriteToken: async () => undefined,
      }),
    ]);
    engine.start.mockResolvedValue({ status: 'started' });
    vscodeMock.window.activeTextEditor = {
      document: {
        uri: { toString: () => 'file:///workspace/main.ts' },
        languageId: 'typescript',
        getText: () => 'content',
        version: 1,
      },
    };
    vscodeMock.window.showQuickPick.mockImplementationOnce(async (items: unknown[]) => items[0]);
    vscodeMock.window.showInputBox.mockResolvedValueOnce('page-key');
    const registry = new CommandRegistry({
      context: context as never,
      engine: engine as never,
      settings: settings as never,
      provider,
      notifications: notifications as never,
      output: vscodeMock.state.outputChannel as never,
    });

    await registry.start();

    expect(vscodeMock.window.showQuickPick).toHaveBeenCalledOnce();
    expect(settings.saveTarget).toHaveBeenCalledWith(
      { baseUrl: 'https://pad.xuxaserver.live/', pagePath: 'page-key' },
      'livepad',
    );
    expect(vscodeMock.window.showInputBox).toHaveBeenCalledOnce();
    expect(vscodeMock.state.secrets.size).toBe(0);
    expect(engine.start).toHaveBeenCalledOnce();
    registry.dispose();
  });

  it('setToken opcional salva o token pela chave hash da página configurada', async () => {
    const context = createContext();
    const notifications = { notifyError: vi.fn() };
    const settings = createSettingsMock({
      baseUrl: 'https://pad.xuxaserver.live/',
      pagePath: 'teacher-private-page',
    });
    const provider = new LivePadProvider({
      httpClient: {} as never,
      getWriteToken: async () => undefined,
      saveWriteToken: async () => undefined,
    });
    const target = provider.validateTarget(settings.getTargetInput());
    const registry = new CommandRegistry({
      context: context as never,
      engine: createEngineMock() as never,
      settings: settings as never,
      provider,
      notifications: notifications as never,
      output: vscodeMock.state.outputChannel as never,
    });
    vscodeMock.window.showInputBox.mockResolvedValueOnce('secure-token');

    await expect(registry.setToken()).resolves.toBe(true);

    const secretKey = livepadTokenSecretKey(target.canonicalUrl);
    expect(secretKey).toMatch(/^dontpadLiveSync\.livepadToken\.[a-f0-9]{64}$/);
    expect(secretKey).not.toContain('teacher-private-page');
    expect(context.secrets.store).toHaveBeenCalledWith(secretKey, 'secure-token');
    expect(vscodeMock.window.showInputBox).toHaveBeenCalledWith(
      expect.objectContaining({ password: true }),
    );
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
    vscodeMock.state.listeners.change?.({ document, contentChanges: [{ text: 'ignored' }] });
    expect(engine.handleDocumentChange).not.toHaveBeenCalled();

    const pinned = {
      uri: { toString: () => 'file:///workspace/pinned.ts' },
      getText: () => 'document contents',
      version: 2,
    };
    vscodeMock.state.listeners.change?.({ document: pinned, contentChanges: [] });
    expect(engine.handleDocumentChange).not.toHaveBeenCalled();
    vscodeMock.state.listeners.change?.({
      document: pinned,
      contentChanges: [{ text: 'updated' }],
    });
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
      expect(item.accessibilityInformation.role).toBe('button');
      expect(item.accessibilityInformation.label).toContain('Open Dontpad Live Sync status —');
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
    await settings.saveTarget(
      { baseUrl: 'https://www.dontpad.com/', pagePath: 'aularesidencia' },
      'dontpad',
    );
    expect(context.globalState.get(LOCAL_TARGET_PATH_KEY)).toBe('aularesidencia');
    expect(context.globalState.get(LOCAL_PROVIDER_ID_KEY)).toBe('dontpad');
    expect(vscodeMock.workspace.getConfiguration).toHaveBeenCalled();
    settings.dispose();
  });

  it('emite uma única atualização ao salvar apenas targetPath e reavalia confiança', async () => {
    const context = createContext();
    const settings = new SettingsController(context as never);
    const onChange = vi.fn();
    settings.onChange(onChange);

    await settings.saveTarget({ baseUrl: 'https://dontpad.com/', pagePath: 'local-only' });
    expect(onChange).toHaveBeenCalledOnce();
    expect(context.globalState.get(LOCAL_TARGET_PATH_KEY)).toBe('local-only');
    expect(vscodeMock.state.globalValues).not.toHaveProperty('targetPath');

    vscodeMock.state.trusted = false;
    vscodeMock.state.trusted = true;
    vscodeMock.state.listeners.trust?.();
    expect(onChange).toHaveBeenCalledTimes(2);
    settings.dispose();
  });

  it('propaga atualizações de configuração para log, HTTP, privacidade e scheduler', async () => {
    const logLevel = vi.spyOn(SanitizedLogger.prototype, 'setLevel');
    const timeout = vi.spyOn(HttpClient.prototype, 'setTimeoutMs');
    const privacyOptions = vi.spyOn(PrivacyGuardService.prototype, 'updateOptions');
    const schedulerOptions = vi.spyOn(SyncEngine.prototype, 'updateSchedulerOptions');
    const context = createContext();
    activate(context as never);

    vscodeMock.state.values = {
      logLevel: 'debug',
      requestTimeoutMs: 12000,
      maxDocumentSizeKB: 32,
      secretDetection: false,
      debounceMs: 400,
      syncIntervalMs: 8000,
      maxWaitMs: 12000,
    };
    vscodeMock.state.globalValues.secretDetection = false;
    vscodeMock.state.listeners.configuration?.({
      affectsConfiguration: (section: string) => section === 'dontpadLiveSync',
    });

    expect(logLevel).toHaveBeenCalledWith('debug');
    expect(timeout).toHaveBeenCalledWith(12000);
    expect(privacyOptions).toHaveBeenCalledWith({ maxBytes: 32 * 1024, secretDetection: false });
    expect(schedulerOptions).toHaveBeenCalledWith({
      debounceMs: 400,
      minIntervalMs: 8000,
      maxWaitMs: 12000,
    });
    await deactivate();
    logLevel.mockRestore();
    timeout.mockRestore();
    privacyOptions.mockRestore();
    schedulerOptions.mockRestore();
  });

  it('encerra a sessão ao renomear a pasta-pai do documento fixado', () => {
    const engine = createEngineMock();
    engine.session = {
      id: 'session-parent-rename',
      pinnedDocument: { uri: 'file:///workspace/course/pinned.ts' },
      isAuthorizedDocument: (uri) => uri === 'file:///workspace/course/pinned.ts',
    };
    const notifications = { notifyPinnedDocumentClosed: vi.fn() };
    const listener = new DocumentListener(engine as never, notifications as never);

    vscodeMock.state.listeners.rename?.({
      files: [{ oldUri: { toString: () => 'file:///workspace/course/' } }],
    });

    expect(engine.stop).toHaveBeenCalledOnce();
    expect(notifications.notifyPinnedDocumentClosed).toHaveBeenCalledOnce();
    listener.dispose();
  });

  it('ignora respostas de conflito obsoletas e impede sobrescrita concorrente', async () => {
    const machine = new SyncStateMachine('STARTING');
    let resolveFirst!: (choice: string) => void;
    let resolveSecond!: (choice: string) => void;
    let resolveThird!: (choice: string) => void;
    let resolveOverwrite!: () => void;
    const forceOverwrite = vi.fn(
      () => new Promise<void>((resolve) => (resolveOverwrite = resolve)),
    );
    const notifications = new NotificationController(machine, forceOverwrite);
    vscodeMock.window.showWarningMessage
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockImplementationOnce(() => new Promise((resolve) => (resolveSecond = resolve)))
      .mockImplementationOnce(() => new Promise((resolve) => (resolveThird = resolve)));

    machine.transition('CONFLICT', 'publish_rejected');
    machine.transition('PENDING', 'document_changed');
    resolveFirst('Overwrite now');
    await Promise.resolve();
    expect(forceOverwrite).not.toHaveBeenCalled();

    machine.transition('CONFLICT', 'publish_rejected');
    resolveSecond('Overwrite now');
    await Promise.resolve();
    expect(forceOverwrite).toHaveBeenCalledOnce();

    machine.transition('PENDING', 'document_changed');
    machine.transition('CONFLICT', 'publish_rejected');
    resolveThird('Overwrite now');
    await Promise.resolve();
    expect(forceOverwrite).toHaveBeenCalledOnce();
    resolveOverwrite();
    await Promise.resolve();
    notifications.dispose();
  });

  it('guarda start e setTarget contra cliques concorrentes', async () => {
    const context = createContext();
    const engine = createEngineMock();
    const settings = createSettingsMock({ baseUrl: 'https://dontpad.com/', pagePath: 'target' });
    const notifications = {
      confirmFirstPost: vi.fn(async () => true),
      confirmTargetChange: vi.fn(async () => true),
      notifyTargetSaved: vi.fn(),
      notifyError: vi.fn(),
      notifyOperationFailed: vi.fn(),
    };
    const provider = new DontpadProvider({ httpClient: {} as never });
    const editor = {
      document: {
        uri: { toString: () => 'file:///workspace/main.ts' },
        languageId: 'typescript',
        getText: () => 'content',
        version: 1,
      },
    };
    vscodeMock.window.activeTextEditor = editor;
    engine.start.mockResolvedValue({ status: 'started' });
    const registry = new CommandRegistry({
      context: context as never,
      engine: engine as never,
      settings: settings as never,
      provider,
      notifications: notifications as never,
      output: vscodeMock.state.outputChannel as never,
    });

    let resolveConfirmation!: (value: boolean) => void;
    notifications.confirmFirstPost.mockImplementation(
      () => new Promise((resolve) => (resolveConfirmation = resolve)),
    );
    const firstStart = registry.start();
    await registry.start();
    expect(notifications.confirmFirstPost).toHaveBeenCalledOnce();
    resolveConfirmation(true);
    await firstStart;
    expect(engine.start).toHaveBeenCalledOnce();

    let resolvePick!: (value: unknown) => void;
    vscodeMock.window.showQuickPick.mockImplementation(
      () => new Promise((resolve) => (resolvePick = resolve)),
    );
    vscodeMock.window.showInputBox.mockResolvedValue('new-target');
    const firstSetTarget = registry.setTarget();
    await expect(registry.setTarget()).resolves.toBe(false);
    expect(vscodeMock.window.showQuickPick).toHaveBeenCalledOnce();
    resolvePick({
      label: 'Dontpad',
      providerId: 'dontpad',
      target: { baseUrl: 'https://dontpad.com/', pagePath: '' },
    });
    await firstSetTarget;
    registry.dispose();
  });

  it('persiste apenas o hash do destino e o timestamp do cooldown em globalState', async () => {
    const context = createContext();
    const engine = createEngineMock();
    engine.start.mockResolvedValue({ status: 'started' });
    const settings = createSettingsMock({
      baseUrl: 'https://dontpad.com/',
      pagePath: 'private-page',
    });
    const notifications = {
      confirmFirstPost: vi.fn(async () => true),
      notifyError: vi.fn(),
      notifyOperationFailed: vi.fn(),
    };
    const provider = new DontpadProvider({ httpClient: {} as never });
    vscodeMock.window.activeTextEditor = {
      document: {
        uri: { toString: () => 'file:///workspace/main.ts' },
        languageId: 'typescript',
        getText: () => 'content',
        version: 1,
      },
    };
    const registry = new CommandRegistry({
      context: context as never,
      engine: engine as never,
      settings: settings as never,
      provider,
      notifications: notifications as never,
      output: vscodeMock.state.outputChannel as never,
    });

    await registry.start();
    const targetHash = context.globalState.get<string>('dontpadLiveSync.lastStartedTargetHash');
    expect(targetHash).toMatch(/^[a-f0-9]{64}$/);
    expect(targetHash).not.toContain('private-page');
    expect(context.globalState.get<number>('dontpadLiveSync.lastStartedAt')).toBeTypeOf('number');

    const changedSettings = createSettingsMock({
      baseUrl: 'https://dontpad.com/',
      pagePath: 'different-page',
    });
    const blockedEngine = createEngineMock();
    const nextRegistry = new CommandRegistry({
      context: context as never,
      engine: blockedEngine as never,
      settings: changedSettings as never,
      provider,
      notifications: notifications as never,
      output: vscodeMock.state.outputChannel as never,
    });
    await nextRegistry.start();
    expect(blockedEngine.start).not.toHaveBeenCalled();
    expect(notifications.notifyError).toHaveBeenCalled();
    registry.dispose();
    nextRegistry.dispose();
  });

  it('deactivate aguarda o stop antes de descartar recursos', async () => {
    const context = createContext();
    let resolveStop!: () => void;
    const stop = vi
      .spyOn(SyncEngine.prototype, 'stop')
      .mockImplementation(() => new Promise<void>((resolve) => (resolveStop = resolve)) as never);
    activate(context as never);
    const output = vscodeMock.state.outputChannel as { dispose: ReturnType<typeof vi.fn> };
    const shutdown = deactivate();
    expect(output.dispose).not.toHaveBeenCalled();
    resolveStop();
    await shutdown;
    expect(output.dispose).toHaveBeenCalledOnce();
    stop.mockRestore();
  });

  it('activate registra os 13 comandos e deactivate encerra engine e todos os recursos', async () => {
    const context = createContext();
    const stop = vi.spyOn(SyncEngine.prototype, 'stop');
    activate(context as never);
    expect(vscodeMock.state.commands.size).toBe(13);
    expect([...vscodeMock.state.commands.keys()]).toEqual(
      expect.arrayContaining([
        'dontpadLiveSync.start',
        'dontpadLiveSync.stop',
        'dontpadLiveSync.pause',
        'dontpadLiveSync.resume',
        'dontpadLiveSync.syncNow',
        'dontpadLiveSync.setTarget',
        'dontpadLiveSync.setToken',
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
    await deactivate();
    expect(stop).toHaveBeenCalledOnce();
    expect(disposeSpies.every((dispose) => dispose.mock.calls.length > 0)).toBe(true);
    expect(
      (vscodeMock.state.outputChannel as { dispose: ReturnType<typeof vi.fn> }).dispose,
    ).toHaveBeenCalledOnce();
    stop.mockRestore();
  });
});
