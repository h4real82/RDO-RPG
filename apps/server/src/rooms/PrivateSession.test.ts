import test from 'node:test';
import assert from 'node:assert/strict';
import { PrivateSessionRoom } from './PrivateSessionRoom';
import { SessionRole, RoomMessage } from '@rdo-rpg/shared';

function createMockClient(sessionId: string) {
  const sentMessages: Array<{ type: string; data: any }> = [];
  const leaveEvents: number[] = [];
  return {
    client: {
      sessionId,
      send: (type: string, data: any) => {
        sentMessages.push({ type, data });
      },
      enqueueRaw: (data: any) => {},
      raw: (data: any) => {},
      leave: (code?: number) => {
        leaveEvents.push(code ?? 1000);
      }
    } as any,
    sentMessages,
    leaveEvents
  };
}

test('PrivateSessionRoom - Room creation, invite code generation and Host assignment', () => {
  const room = new PrivateSessionRoom();
  room.onCreate({ capacity: 4 });

  assert.ok(room.state.inviteCode.startsWith('VAL-'), 'Invite code should start with VAL-');
  assert.equal(room.state.capacity, 4);
  assert.equal(room.state.isLocked, false);

  const mockHost = createMockClient('sess_host');
  room.clients.push(mockHost.client);

  const authAllowed = room.onAuth(mockHost.client, {});
  assert.equal(authAllowed, true);

  room.onJoin(mockHost.client, { username: 'ArthurMorgan' });

  assert.equal(room.state.hostSessionId, 'sess_host');
  const player = room.state.players.get('sess_host')!;
  assert.equal(player.role, SessionRole.HOST);

  const infoMsg = mockHost.sentMessages.find((m) => m.type === 'session_info');
  assert.ok(infoMsg);
  assert.equal(infoMsg.data.inviteCode, room.state.inviteCode);
  assert.equal(infoMsg.data.role, SessionRole.HOST);
});

test('PrivateSessionRoom - Invite code access check: valid code succeeds, invalid code rejected', () => {
  const room = new PrivateSessionRoom();
  room.onCreate({ inviteCode: 'VAL-TEST', capacity: 4 });

  const mockHost = createMockClient('sess_host');
  room.clients.push(mockHost.client);
  room.onJoin(mockHost.client, { username: 'Host' });

  const mockGuestValid = createMockClient('sess_valid');
  const authValid = room.onAuth(mockGuestValid.client, { inviteCode: 'VAL-TEST' });
  assert.equal(authValid, true);

  const mockGuestInvalid = createMockClient('sess_invalid');
  assert.throws(
    () => room.onAuth(mockGuestInvalid.client, { inviteCode: 'VAL-WRONG' }),
    (err: any) => err.message === 'INVALID_INVITE_CODE'
  );
});

test('PrivateSessionRoom - Capacity enforcement: rejects when full', () => {
  const room = new PrivateSessionRoom();
  room.onCreate({ inviteCode: 'VAL-DUO', capacity: 2 });

  const mock1 = createMockClient('sess_1');
  room.clients.push(mock1.client);
  room.onJoin(mock1.client, { username: 'Arthur' });

  const mock2 = createMockClient('sess_2');
  room.clients.push(mock2.client);
  room.onJoin(mock2.client, { username: 'John', inviteCode: 'VAL-DUO' });

  // 3rd client attempts to join capacity-2 room
  const mock3 = createMockClient('sess_3');
  assert.throws(
    () => room.onAuth(mock3.client, { inviteCode: 'VAL-DUO' }),
    (err: any) => err.message === 'ROOM_FULL'
  );
});

test('PrivateSessionRoom - Lock and unlock controls: locked room rejects new joins', () => {
  const room = new PrivateSessionRoom();
  room.onCreate({ inviteCode: 'VAL-LOCK', capacity: 4 });

  const mockHost = createMockClient('sess_host');
  room.clients.push(mockHost.client);
  room.onJoin(mockHost.client, { username: 'Host' });

  // Host locks the session
  const lockHandler = (room as any).onMessageHandlers[RoomMessage.LOCK_SESSION];
  lockHandler(mockHost.client);
  assert.equal(room.state.isLocked, true);

  // Guest attempts to join locked session
  const mockGuest = createMockClient('sess_guest');
  assert.throws(
    () => room.onAuth(mockGuest.client, { inviteCode: 'VAL-LOCK' }),
    (err: any) => err.message === 'ROOM_LOCKED'
  );

  // Host unlocks session
  const unlockHandler = (room as any).onMessageHandlers[RoomMessage.UNLOCK_SESSION];
  unlockHandler(mockHost.client);
  assert.equal(room.state.isLocked, false);

  // Now guest can join
  const allowed = room.onAuth(mockGuest.client, { inviteCode: 'VAL-LOCK' });
  assert.equal(allowed, true);
});

test('PrivateSessionRoom - Host leaves and transfers role to remaining member', async () => {
  const room = new PrivateSessionRoom();
  room.onCreate({ inviteCode: 'VAL-HOST', capacity: 4 });

  const mockHost = createMockClient('sess_host');
  const mockMember = createMockClient('sess_member');

  room.clients.push(mockHost.client, mockMember.client);
  room.onJoin(mockHost.client, { username: 'Dutch' });
  room.onJoin(mockMember.client, { username: 'Arthur', inviteCode: 'VAL-HOST' });

  assert.equal(room.state.hostSessionId, 'sess_host');

  // Host leaves
  await room.onLeave(mockHost.client, true);

  // Host role transferred to Arthur
  assert.equal(room.state.hostSessionId, 'sess_member');
  const newHost = room.state.players.get('sess_member')!;
  assert.equal(newHost.role, SessionRole.HOST);
});

