import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom';
import {
  SessionRole,
  RoomMessage,
  MAX_CHAT_MESSAGE_LENGTH,
  sanitizeChatMessage,
  checkChatRateLimit,
  canPerformModerationAction,
  VOICE_PLATFORM_POLICY
} from '@rdo-rpg/shared';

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

test('WorldRoom - Session roles: first player is Host, subsequent players are Members', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const { client: client1 } = createMockClient('session_arthur');
  room.clients.push(client1);
  room.onJoin(client1, { username: 'ArthurMorgan', discordId: 'discord_arthur' });

  assert.equal(room.state.hostSessionId, 'session_arthur');
  const player1 = room.state.players.get('session_arthur')!;
  assert.equal(player1.role, SessionRole.HOST);

  const { client: client2 } = createMockClient('session_john');
  room.clients.push(client2);
  room.onJoin(client2, { username: 'JohnMarston', discordId: 'discord_john' });

  const player2 = room.state.players.get('session_john')!;
  assert.equal(player2.role, SessionRole.MEMBER);
  assert.equal(room.state.hostSessionId, 'session_arthur'); // Host remains Arthur
});

test('WorldRoom - Duplicate session drops older connection cleanly', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mock1 = createMockClient('session_arthur_1');
  room.clients.push(mock1.client);
  room.onJoin(mock1.client, { username: 'Arthur', discordId: 'discord_arthur' });
  assert.equal(room.state.players.has('session_arthur_1'), true);

  // Second connection with same discordId
  const mock2 = createMockClient('session_arthur_2');
  room.clients.push(mock2.client);
  room.onJoin(mock2.client, { username: 'Arthur', discordId: 'discord_arthur' });

  // Older session was dropped with code 4002
  assert.equal(mock1.leaveEvents.includes(4002), true);
  assert.equal(room.state.players.has('session_arthur_1'), false);
  assert.equal(room.state.players.has('session_arthur_2'), true);
});

test('WorldRoom - Host leaves and transfers role to active Moderator or Member', async () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mockHost = createMockClient('session_host');
  const mockMod = createMockClient('session_mod');
  const mockMember = createMockClient('session_member');

  room.clients.push(mockHost.client, mockMod.client, mockMember.client);
  room.onJoin(mockHost.client, { username: 'Dutch', discordId: 'discord_dutch' });
  room.onJoin(mockMod.client, { username: 'Hosea', discordId: 'discord_hosea', role: SessionRole.MODERATOR });
  room.onJoin(mockMember.client, { username: 'Lenny', discordId: 'discord_lenny' });

  assert.equal(room.state.hostSessionId, 'session_host');

  // Host leaves with consent
  await room.onLeave(mockHost.client, true);

  // Role should have transferred to Moderator Hosea
  assert.equal(room.state.hostSessionId, 'session_mod');
  const newHost = room.state.players.get('session_mod')!;
  assert.equal(newHost.role, SessionRole.HOST);
});

test('WorldRoom - Chat message validation, HTML stripping and broadcast', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mock = createMockClient('session_arthur');
  room.clients.push(mock.client);
  room.onJoin(mock.client, { username: 'Arthur', discordId: 'discord_arthur' });

  let broadcastMessage: any = null;
  room.broadcast = ((type: any, data: any) => {
    if (type === RoomMessage.CHAT && data.senderSessionId === 'session_arthur') {
      broadcastMessage = data;
    }
  }) as any;

  // Dispatch CHAT message with malicious script tag
  const chatHandler = (room as any).onMessageHandlers[RoomMessage.CHAT];
  assert.ok(chatHandler, 'Chat message handler should be registered');

  chatHandler(mock.client, {
    message: '<script>alert("hack")</script>Hello Valentine & Friends!'
  });

  assert.ok(broadcastMessage, 'Sanitized chat message should have been broadcast');
  assert.equal(broadcastMessage.message.includes('<script>'), false);
  assert.equal(broadcastMessage.message.includes('&amp;'), true);
  assert.equal(broadcastMessage.sender, 'Arthur');
});

test('WorldRoom - Rate limiting blocks messages after 5 rapid dispatches', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mock = createMockClient('session_spammer');
  room.clients.push(mock.client);
  room.onJoin(mock.client, { username: 'Spammer', discordId: 'discord_spammer' });

  const chatHandler = (room as any).onMessageHandlers[RoomMessage.CHAT];

  for (let i = 0; i < 5; i++) {
    chatHandler(mock.client, { message: `Message ${i + 1}` });
  }

  // 6th message should trigger rate limit error
  chatHandler(mock.client, { message: 'Message 6 (Spam)' });

  const errorMsg = mock.sentMessages.find((m) => m.type === RoomMessage.CHAT_ERROR);
  assert.ok(errorMsg, 'Expected CHAT_ERROR for rate limited spammer');
  assert.equal(errorMsg.data.code, 'RATE_LIMITED');
});

test('WorldRoom - Mute and Unmute blocks muted client from chatting', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mockMod = createMockClient('session_mod');
  const mockTroublemaker = createMockClient('session_troll');

  room.clients.push(mockMod.client, mockTroublemaker.client);
  room.onJoin(mockMod.client, { username: 'Sheriff', discordId: 'discord_sheriff' });
  room.onJoin(mockTroublemaker.client, { username: 'Troublemaker', discordId: 'discord_troll' });

  const muteHandler = (room as any).onMessageHandlers[RoomMessage.MUTE_PLAYER];
  const chatHandler = (room as any).onMessageHandlers[RoomMessage.CHAT];
  const unmuteHandler = (room as any).onMessageHandlers[RoomMessage.UNMUTE_PLAYER];

  // Sheriff mutes troublemaker
  muteHandler(mockMod.client, { targetSessionId: 'session_troll', durationSeconds: 60 });
  const trollPlayer = room.state.players.get('session_troll')!;
  assert.equal(trollPlayer.isMuted, true);

  // Troublemaker attempts to chat while muted
  chatHandler(mockTroublemaker.client, { message: 'I cannot be silenced!' });
  const muteError = mockTroublemaker.sentMessages.find((m) => m.type === RoomMessage.CHAT_ERROR && m.data.code === 'MUTED');
  assert.ok(muteError, 'Expected MUTED chat error');

  // Sheriff unmutes troublemaker
  unmuteHandler(mockMod.client, { targetSessionId: 'session_troll' });
  assert.equal(trollPlayer.isMuted, false);
});

test('WorldRoom - Delete message permissions: author or moderator allowed, unprivileged member rejected', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mockMod = createMockClient('session_mod');
  const mockAuthor = createMockClient('session_author');
  const mockRandom = createMockClient('session_random');

  room.clients.push(mockMod.client, mockAuthor.client, mockRandom.client);
  room.onJoin(mockMod.client, { username: 'HostDutch', discordId: 'discord_dutch' });
  room.onJoin(mockAuthor.client, { username: 'AuthorJohn', discordId: 'discord_john' });
  room.onJoin(mockRandom.client, { username: 'RandomBill', discordId: 'discord_bill' });

  const chatHandler = (room as any).onMessageHandlers[RoomMessage.CHAT];
  const deleteHandler = (room as any).onMessageHandlers[RoomMessage.DELETE_CHAT_MESSAGE];

  let broadcastMsg: any = null;
  room.broadcast = ((type: any, data: any) => {
    if (type === RoomMessage.CHAT && data.senderSessionId === 'session_author') {
      broadcastMsg = data;
    }
  }) as any;

  // John sends a message
  chatHandler(mockAuthor.client, { message: 'Regrettable comment' });
  assert.ok(broadcastMsg);
  const msgId = broadcastMsg.id;

  // Bill (random member) attempts to delete John's message -> unauthorized
  deleteHandler(mockRandom.client, { messageId: msgId });
  const authError = mockRandom.sentMessages.find((m) => m.type === RoomMessage.CHAT_ERROR && m.data.code === 'UNAUTHORIZED');
  assert.ok(authError, 'Unauthorized member should not delete another members message');

  // Dutch (host/moderator) deletes John's message -> allowed and broadcast CHAT_DELETED
  let deletedBroadcast: any = null;
  room.broadcast = ((type: any, data: any) => {
    if (type === RoomMessage.CHAT_DELETED) {
      deletedBroadcast = data;
    }
  }) as any;

  deleteHandler(mockMod.client, { messageId: msgId });
  assert.ok(deletedBroadcast);
  assert.equal(deletedBroadcast.messageId, msgId);
});

test('WorldRoom - Reporting player logs report and acknowledges submitter', () => {
  const room = new WorldRoom();
  room.onCreate({ skipSimulationInterval: true });

  const mockReporter = createMockClient('session_reporter');
  const mockReported = createMockClient('session_reported');

  room.clients.push(mockReporter.client, mockReported.client);
  room.onJoin(mockReporter.client, { username: 'Arthur', discordId: 'discord_arthur' });
  room.onJoin(mockReported.client, { username: 'Micah', discordId: 'discord_micah' });

  const reportHandler = (room as any).onMessageHandlers[RoomMessage.REPORT_PLAYER];
  reportHandler(mockReporter.client, {
    targetSessionId: 'session_reported',
    targetUsername: 'Micah',
    reason: 'Rat behavior and griefing',
    details: 'Betrayed the camp at Beaver Hollow'
  });

  assert.equal(room.moderationReports.length, 1);
  assert.equal(room.moderationReports[0].targetUsername, 'Micah');
  assert.equal(room.moderationReports[0].reason, 'Rat behavior and griefing');

  const ack = mockReporter.sentMessages.find((m) => m.type === RoomMessage.REPORT_PLAYER);
  assert.ok(ack && ack.data.success === true);
});

test('WorldRoom & Shared Contracts - Voice policy platform boundaries', () => {
  assert.equal(VOICE_PLATFORM_POLICY.mode, 'platform_discord_voice');
  assert.equal(VOICE_PLATFORM_POLICY.inEngineProximityVoiceSupported, false);
  assert.equal(VOICE_PLATFORM_POLICY.maxChatLength, MAX_CHAT_MESSAGE_LENGTH);
});

test('shared chat budget releases the oldest slot exactly at 5000 ms', () => {
  let timestamps: number[] = [];
  for (let i = 0; i < 5; i++) {
    const check = checkChatRateLimit(timestamps, undefined, undefined, 100 + i);
    assert.equal(check.allowed, true);
    timestamps = check.activeTimestamps;
  }
  const blocked = checkChatRateLimit(timestamps, undefined, undefined, 5099);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterMs, 1);
  assert.equal(checkChatRateLimit(timestamps, undefined, undefined, 5100).allowed, true);
});
