import * as vscode from 'vscode';

function t(message: string, ...args: (string | number)[]): string {
  return vscode.l10n.t(message, ...args);
}

export const messages = {
  commandStart: () => t('Start live sync'),
  commandStop: () => t('Stop live sync'),
  commandPause: () => t('Pause live sync'),
  commandResume: () => t('Resume live sync'),
  commandSyncNow: () => t('Sync now'),
  commandSetTarget: () => t('Set target page'),
  commandChangeDocument: () => t('Change pinned document'),
  commandCopyLink: () => t('Copy page link'),
  commandOpenPage: () => t('Open page'),
  commandShowStatus: () => t('Show sync status'),
  commandShowLogs: () => t('Show diagnostics'),
  commandReset: () => t('Reset local target'),
  chooseEndpoint: () => t('Choose a Dontpad endpoint'),
  chooseProvider: () => t('Choose a publishing provider'),
  livepadEndpoint: () => t('XuxaServer LivePad'),
  dontpadEndpoint: () => t('Dontpad'),
  dontpadWwwEndpoint: () => t('Dontpad (www)'),
  customLivepadEndpoint: () => t('Another compatible LivePad server (HTTPS)'),
  selfHostedCompatible: () => t('Self-hosted compatible server'),
  customLivepadUrlPrompt: () => t('Enter the base HTTPS URL for the custom LivePad server'),
  writeTokenPrompt: () => t('Enter the LivePad write token; it is stored securely in VS Code.'),
  writeTokenPlaceholder: () => t('LivePad write token'),
  writeTokenSaved: () => t('LivePad write token saved securely.'),
  writeTokenRemoved: () => t('LivePad write token removed.'),
  defaultEndpoint: () => t('Default endpoint'),
  alternativeEndpoint: () => t('Alternative endpoint'),
  stateLabel: (state: string) => {
    const labels: Record<string, () => string> = {
      IDLE: () => t('Inactive'),
      STARTING: () => t('Connecting'),
      CONNECTED: () => t('Connected'),
      PENDING: () => t('Pending changes'),
      SYNCING: () => t('Sending'),
      SYNCED: () => t('Synchronized'),
      PAUSED: () => t('Paused'),
      CONFLICT: () => t('Conflict'),
      RATE_LIMITED: () => t('Rate limited'),
      OFFLINE: () => t('Offline'),
      BLOCKED: () => t('Blocked by privacy guard'),
      ERROR: () => t('Error'),
      STOPPING: () => t('Stopping'),
    };
    return labels[state]?.() ?? state;
  },
  targetPathPrompt: (baseUrl: string) => t('Enter the page path for {0}', baseUrl),
  targetPathPlaceholder: () => t('aularesidencia'),
  invalidTarget: (reason: string) => t('Invalid page path: {0}', reason),
  targetSaved: () => t('Dontpad target saved locally.'),
  publicPostTitle: () => t('Confirm public publication'),
  publicPostWarning: () =>
    t(
      'Dontpad pages are public: anyone with the page URL may view and edit their contents. Continue?',
    ),
  continue: () => t('Continue'),
  cancel: () => t('Cancel'),
  targetChangeWarning: () =>
    t(
      'Changing the target may be subject to a 10-minute cooldown. School NAT networks can make users appear to share one address and trigger service limits. Continue?',
    ),
  targetChangeCooldown: () => t('A 10-minute cooldown may apply after changing pages.'),
  cooldownActive: (minutes: number) =>
    t('The 10-minute target-change cooldown is active. Try again in about {0} minute(s).', minutes),
  remoteOverwriteTitle: () => t('Remote page already has different content'),
  remoteOverwriteWarning: () =>
    t(
      'The page contains content different from this document. Starting will overwrite that public content. Continue?',
    ),
  overwrite: () => t('Overwrite'),
  forceOverwrite: () => t('Overwrite now'),
  conflict: () => t('A remote conflict needs your attention. No content was overwritten.'),
  rateLimited: () =>
    t(
      'Dontpad returned HTTP 429. Synchronization is paused; wait for the service limit to clear. Do not retry more often.',
    ),
  blocked: () =>
    t(
      'Publication blocked by the privacy guard. Review the document or its file path; detected content is never shown.',
    ),
  pinnedDocumentClosed: () =>
    t('The pinned document was closed or renamed. The sync session has been stopped.'),
  noActiveEditor: () => t('Open a text editor before starting live sync.'),
  noTarget: () => t('Choose a target page first.'),
  started: () => t('Live sync started.'),
  stopped: () => t('Live sync stopped.'),
  paused: () => t('Live sync paused.'),
  resumed: () => t('Live sync resumed.'),
  syncedNow: () => t('A sync has been scheduled.'),
  copied: () => t('Page link copied to clipboard.'),
  targetMissing: () => t('No target page is configured.'),
  resetComplete: () => t('The session was stopped and the local target was cleared.'),
  operationFailed: () => t('The operation failed. See the sanitized output for details.'),
  openStatus: (state: string) => t('Current state: {0}', state),
  stateActionForce: () => t('Overwrite now'),
  stateActionSafe: () => t('Use safe conflict handling'),
  stateActionOverride: () => t('Allow instructor override after bootstrap'),
  overrideEnabled: () => t('Instructor override enabled for this session after bootstrap.'),
  safePolicyEnabled: () => t('Safe conflict handling enabled.'),
  logsTitle: () => t('Dontpad Live Sync'),
  stateIdle: () => t('Inactive'),
  stateStarting: () => t('Connecting'),
  stateConnected: () => t('Connected'),
  statePending: () => t('Pending changes'),
  stateSyncing: () => t('Sending'),
  stateSynced: () => t('Synchronized'),
  statePaused: () => t('Paused'),
  stateConflict: () => t('Conflict'),
  stateRateLimited: () => t('Rate limited'),
  stateOffline: () => t('Offline'),
  stateBlocked: () => t('Blocked by privacy guard'),
  stateError: () => t('Error'),
  stateStopping: () => t('Stopping'),
  statusLabel: (state: string) => t('Open Dontpad Live Sync status — {0}', state),
  statusTooltip: (state: string) =>
    t('Dontpad live sync state: {0}. Document contents and page secrets are not displayed.', state),
} as const;
