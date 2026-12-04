import type { SyncState } from '../types/sync';

export type TransitionListener = (prev: SyncState, next: SyncState, reason: string) => void;

const TRANSITIONS: Readonly<Record<SyncState, readonly SyncState[]>> = {
  IDLE: ['STARTING', 'BLOCKED', 'STOPPING'],
  STARTING: ['CONNECTED', 'BLOCKED', 'ERROR', 'CONFLICT', 'OFFLINE', 'RATE_LIMITED', 'STOPPING'],
  CONNECTED: [
    'PENDING',
    'SYNCING',
    'PAUSED',
    'CONFLICT',
    'RATE_LIMITED',
    'OFFLINE',
    'BLOCKED',
    'ERROR',
    'STOPPING',
  ],
  PENDING: [
    'SYNCING',
    'SYNCED',
    'CONNECTED',
    'PAUSED',
    'CONFLICT',
    'RATE_LIMITED',
    'OFFLINE',
    'BLOCKED',
    'ERROR',
    'STOPPING',
  ],
  SYNCING: [
    'SYNCED',
    'PENDING',
    'CONNECTED',
    'PAUSED',
    'CONFLICT',
    'RATE_LIMITED',
    'OFFLINE',
    'BLOCKED',
    'ERROR',
    'STOPPING',
  ],
  SYNCED: [
    'PENDING',
    'SYNCING',
    'PAUSED',
    'CONFLICT',
    'RATE_LIMITED',
    'OFFLINE',
    'BLOCKED',
    'ERROR',
    'STOPPING',
  ],
  PAUSED: ['CONNECTED', 'PENDING', 'BLOCKED', 'STOPPING'],
  CONFLICT: ['SYNCING', 'PENDING', 'PAUSED', 'CONNECTED', 'BLOCKED', 'STOPPING'],
  RATE_LIMITED: ['CONNECTED', 'PENDING', 'PAUSED', 'BLOCKED', 'STOPPING'],
  OFFLINE: ['PENDING', 'SYNCING', 'SYNCED', 'CONNECTED', 'PAUSED', 'BLOCKED', 'ERROR', 'STOPPING'],
  BLOCKED: ['CONNECTED', 'STOPPING'],
  ERROR: ['STARTING', 'CONNECTED', 'PENDING', 'BLOCKED', 'STOPPING'],
  STOPPING: ['IDLE'],
};

export class SyncStateMachine {
  private current: SyncState;
  private readonly listeners = new Set<TransitionListener>();

  constructor(initialState: SyncState = 'IDLE') {
    this.current = initialState;
  }

  get state(): SyncState {
    return this.current;
  }

  onTransition(listener: TransitionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  transition(next: SyncState, reason: string): void {
    if (!TRANSITIONS[this.current].includes(next)) {
      throw new Error(`Transição inválida: ${this.current} -> ${next} (${reason}).`);
    }
    const previous = this.current;
    this.current = next;
    for (const listener of this.listeners) listener(previous, next, reason);
  }
}
