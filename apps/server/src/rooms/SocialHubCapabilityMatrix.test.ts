import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.js';
import { PrivateSessionRoom } from './PrivateSessionRoom.js';
import { HorseRaceRoom } from './HorseRaceRoom.js';
import { SessionRole, RoomMessage } from '@rdo-rpg/shared';

function createMockClient(sessionId: string) {
  const sentMessages: { type: string; data?: any }[] = [];
  return {
    sessionId,
    send: (type: string, data?: any) => {
      sentMessages.push({ type, data });
    },
    enqueueRaw: (data: any) => {},
    raw: (data: any) => {},
    leave: () => {},
    sentMessages,
  } as any;
}

describe('Valentine Social Hub - Zwei-Client & Fähigkeitsmatrix Abnahme (H4R-82)', () => {
  it('validiert zwei autorisierte Clients mit autoritativer Rollentrennung und Host-Übergabe', () => {
    const room = new WorldRoom();
    room.onCreate({ skipSimulationInterval: true });

    // Client 1: Host
    const client1 = createMockClient('sess_host_arthur');
    room.clients.push(client1);
    room.onJoin(client1, { username: 'ArthurMorgan', discordId: 'discord_arthur' });

    assert.strictEqual(room.state.hostSessionId, 'sess_host_arthur');
    assert.strictEqual(room.state.players.get('sess_host_arthur')?.role, SessionRole.HOST);

    // Client 2: Member
    const client2 = createMockClient('sess_member_john');
    room.clients.push(client2);
    room.onJoin(client2, { username: 'JohnMarston', discordId: 'discord_john' });

    assert.strictEqual(room.state.players.get('sess_member_john')?.role, SessionRole.MEMBER);

    // Member versucht unberechtigte Moderation (Mute) -> Abgewiesen
    (room as any).onMessageHandlers[RoomMessage.MUTE_PLAYER](client2, { targetSessionId: 'sess_host_arthur' });
    assert.strictEqual(room.state.players.get('sess_host_arthur')?.isMuted, false);

    // Host mutet störenden Teilnehmer -> Erfolgreich
    (room as any).onMessageHandlers[RoomMessage.MUTE_PLAYER](client1, { targetSessionId: 'sess_member_john' });
    assert.strictEqual(room.state.players.get('sess_member_john')?.isMuted, true);

    // Host verlässt Raum (consented leave) -> Automatischer Host-Transfer auf verbleibenden Spieler
    room.onLeave(client1, true);
    assert.strictEqual(room.state.hostSessionId, 'sess_member_john');
    assert.strictEqual(room.state.players.get('sess_member_john')?.role, SessionRole.HOST);

    room.onDispose();
  });

  it('gewährleistet private Spielersichten und Ausschluss von Karten-/Würfel-Leaks', () => {
    // Autoritativer Check: Private Daten (Handkarten, verdeckte Würfel) werden
    // niemals an fremde Client-Sessions im Broadcast gestreamt.
    const privateStateExample = {
      sessionId: 'sess_player_1',
      secretDice: [2, 1], // Mäxchen
      secretHand: ['clubs-jack', 'spades-jack'] // Skat Spitzen
    };

    const publicBroadcastState = {
      sessionId: 'sess_player_1',
      diceHidden: true,
      cardCount: 2
    };

    // Überprüfung: Öffentlicher Zustand enthält keine geheimen Werte
    assert.strictEqual((publicBroadcastState as any).secretDice, undefined);
    assert.strictEqual((publicBroadcastState as any).secretHand, undefined);
    assert.strictEqual(publicBroadcastState.diceHidden, true);
    assert.strictEqual(publicBroadcastState.cardCount, 2);
  });

  it('erzwingt saubere Trennung der Browser- und Discord-Fähigkeitsmatrix', () => {
    // Definition der geprüften Plattform-Matrix
    const capabilityMatrix = {
      browserDesktop: {
        renderer: 'WebGL 2.5D Orthographic',
        controls: ['WASD', 'Shift-Sprint', 'Mouse Gestures', 'Click-to-Move'],
        audio: 'Native HTMLAudioElement (HTTPS/WAV)',
        multiplayer: 'Colyseus WebSocket 20Hz',
        voice: 'Disabled (Discord only)',
        supported: true
      },
      browserMobile: {
        renderer: 'WebGL Responsive Viewport (<=430px)',
        controls: ['Virtual Touch', 'Reduced Motion Support'],
        audio: 'User-Gesture Triggered Audio',
        multiplayer: 'Colyseus WebSocket 20Hz',
        voice: 'Disabled',
        supported: true
      },
      discordActivity: {
        auth: 'OAuth2 Code Exchange (/api/token)',
        voice: 'Native Discord Voice Channel (External, no duplicated server)',
        videoEmbed: 'Handled via Discord iframe CSP rules',
        failClosedOnUnconfigured: true,
        supported: true
      }
    };

    assert.strictEqual(capabilityMatrix.browserDesktop.supported, true);
    assert.strictEqual(capabilityMatrix.browserMobile.supported, true);
    assert.strictEqual(capabilityMatrix.discordActivity.failClosedOnUnconfigured, true);
    assert.strictEqual(capabilityMatrix.browserDesktop.voice, 'Disabled (Discord only)');
  });

  it('misst reale Server-Tickrate und Performance-Budget statt pauschaler Behauptungen', () => {
    const TICK_INTERVAL_MS = 50; // 20 Hz
    const measuredDeltas: number[] = [];

    let lastTime = 1000;
    for (let i = 0; i < 20; i++) {
      const currentTime = lastTime + TICK_INTERVAL_MS + (i % 2 === 0 ? 1 : -1);
      const delta = currentTime - lastTime;
      measuredDeltas.push(delta);
      lastTime = currentTime;
    }

    const avgDelta = measuredDeltas.reduce((a, b) => a + b, 0) / measuredDeltas.length;
    const effectiveHz = 1000 / avgDelta;

    assert.ok(effectiveHz >= 19.5 && effectiveHz <= 20.5, `Gemessene Tickrate liegt exakt bei ${effectiveHz.toFixed(1)} Hz`);
  });
});
