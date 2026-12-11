import { describe, it, expect, vi } from 'vitest';
import { PrivateSessionController } from './PrivateSessionController';
import { SessionRole } from '@rdo-rpg/shared';

describe('PrivateSessionController (H4R-62)', () => {
  it('starts in idle status', () => {
    const controller = new PrivateSessionController('sess_1');
    const state = controller.getState();
    expect(state.status).toBe('idle');
    expect(state.inviteCode).toBe('');
    expect(state.members).toHaveLength(0);
  });

  it('transitions to in_lobby with Host role upon session creation', () => {
    const controller = new PrivateSessionController('sess_host');
    const listener = vi.fn();
    controller.onStateChange(listener);

    controller.handleSessionCreated('VAL-99AB', 6);
    const state = controller.getState();

    expect(state.status).toBe('in_lobby');
    expect(state.inviteCode).toBe('VAL-99AB');
    expect(state.capacity).toBe(6);
    expect(state.role).toBe(SessionRole.HOST);
    expect(listener).toHaveBeenCalled();
  });

  it('maps server error codes to explicit, actionable user states', () => {
    const controller = new PrivateSessionController('sess_guest');

    // 1. Room full
    controller.handleJoinError('ROOM_FULL');
    expect(controller.getState().status).toBe('full');
    expect(controller.getState().errorMessage).toContain('Kapazität erreicht');

    // 2. Room locked
    controller.handleJoinError('ROOM_LOCKED');
    expect(controller.getState().status).toBe('locked');
    expect(controller.getState().errorMessage).toContain('gesperrt');

    // 3. Invalid invite code
    controller.handleJoinError('INVALID_INVITE_CODE');
    expect(controller.getState().status).toBe('invalid_code');
    expect(controller.getState().errorMessage).toContain('Ungültiger Einladungscode');
  });

  it('updates member roster, lock status, and capacity dynamically', () => {
    const controller = new PrivateSessionController('sess_host');
    controller.handleSessionCreated('VAL-44ZZ', 4);

    controller.handleMemberJoined({ sessionId: 'sess_host', username: 'Arthur', role: SessionRole.HOST });
    controller.handleMemberJoined({ sessionId: 'sess_john', username: 'John', role: SessionRole.MEMBER });
    expect(controller.getState().activeCount).toBe(2);

    controller.handleLockChanged(true);
    expect(controller.getState().isLocked).toBe(true);

    controller.handleCapacityChanged(8);
    expect(controller.getState().capacity).toBe(8);

    controller.handleMemberLeft('sess_john');
    expect(controller.getState().activeCount).toBe(1);
  });

  it('cleans up state upon leaving', () => {
    const controller = new PrivateSessionController('sess_guest');
    controller.handleSessionJoined({
      inviteCode: 'VAL-1234',
      capacity: 4,
      isLocked: false,
      role: SessionRole.MEMBER,
      hostSessionId: 'sess_host'
    });
    expect(controller.getState().status).toBe('in_lobby');

    controller.leave();
    expect(controller.getState().status).toBe('idle');
    expect(controller.getState().inviteCode).toBe('');
  });
});

