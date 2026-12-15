import type { Client, Room } from 'colyseus';
import { Player, SESSION_RECONNECT_SECONDS } from '@rdo-rpg/shared';
import { serverTelemetry } from '../admin/ServerTelemetry';

export class RoomSessionLifecycle {
  private readonly pending = new Map<string, ReturnType<Room['allowReconnection']>>();

  createPlayer(sessionId: string, identity: { id?: string; username?: string; avatar?: string }, fallbackName: string): Player {
    const player = new Player();
    player.id = player.sessionId = sessionId;
    player.discordId = identity.id || 'anon_' + sessionId.slice(0, 6);
    player.username = identity.username || fallbackName + sessionId.slice(0, 4);
    player.avatar = identity.avatar || '';
    return player;
  }

  *duplicates(players: Iterable<Player>, identity: string, sessionId: string): IterableIterator<Player> {
    for (const player of players) {
      if (player.sessionId !== sessionId && player.discordId === identity) yield player;
    }
  }

  terminate(sessionId: string, client: Client | undefined, code: number, cleanup: () => void): void {
    this.pending.get(sessionId)?.reject?.(false);
    cleanup();
    client?.leave(code);
  }

  async reconnect(room: Room, client: Client, seconds = SESSION_RECONNECT_SECONDS): Promise<boolean> {
    const pending = room.allowReconnection(client, seconds);
    this.pending.set(client.sessionId, pending);
    try {
      await pending;
      serverTelemetry.recordWsReconnect();
      return true;
    } catch {
      return false;
    } finally {
      if (this.pending.get(client.sessionId) === pending) this.pending.delete(client.sessionId);
    }
  }
}
