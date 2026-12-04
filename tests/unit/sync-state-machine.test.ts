import { describe, expect, it, vi } from 'vitest';
import { SyncStateMachine } from '../../src/domain/entities/sync-state-machine';

describe('SyncStateMachine', () => {
  it('valida transições e notifica listeners com motivo', () => {
    const machine = new SyncStateMachine();
    const listener = vi.fn();
    machine.onTransition(listener);

    machine.transition('STARTING', 'begin');
    machine.transition('CONNECTED', 'bootstrap');

    expect(machine.state).toBe('CONNECTED');
    expect(listener).toHaveBeenNthCalledWith(1, 'IDLE', 'STARTING', 'begin');
    expect(listener).toHaveBeenNthCalledWith(2, 'STARTING', 'CONNECTED', 'bootstrap');
  });

  it('rejeita uma transição não permitida sem alterar o estado', () => {
    const machine = new SyncStateMachine();

    expect(() => machine.transition('SYNCED', 'invalid')).toThrow(
      'Transição inválida: IDLE -> SYNCED',
    );
    expect(machine.state).toBe('IDLE');
  });
});
