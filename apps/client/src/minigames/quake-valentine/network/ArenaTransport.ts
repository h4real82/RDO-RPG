import { Client, type Room } from 'colyseus.js';
import type { QuakeArenaState } from '@rdo-rpg/shared';
import type { ArenaActorState, QuakeWeaponId } from '../types';

export interface ArenaNetworkHandle {
  readonly modeLabel: string;
  readonly isOnline: boolean;
  sendState(local: ArenaActorState): void;
  sendStartMatch(): void;
  sendHit(victimId: string, damage: number, weaponId: QuakeWeaponId): void;
  dispose(): void;
}

/**
 * Attempts to connect to the Colyseus `quake_valentine` room via `/colyseus`.
 * Falls back cleanly to local 3-bot simulation during solo `pnpm dev` play.
 */
export async function connectArenaTransport(username: string): Promise<ArenaNetworkHandle> {
  if (typeof window === 'undefined') {
    return createLocalHandle();
  }
  let cancelled = false;
  let joinedRoom: Room<QuakeArenaState> | undefined;
  try {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const endpoint = `${protocol}//${window.location.host}/colyseus`;
    const client = new Client(endpoint);
    const joinPromise = client.joinOrCreate<QuakeArenaState>('quake_valentine', { username }).then((room) => {
      if (cancelled) {
        void room.leave().catch(() => {});
      } else {
        joinedRoom = room;
      }
      return room;
    });
    const room = await Promise.race([
      joinPromise,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 1400)),
    ]);

    return {
      modeLabel: 'COLYSEUS ARENA',
      isOnline: true,
      sendState(local: ArenaActorState) {
        try {
          room.send('qv_state', {
            x: local.position.x,
            y: local.position.y,
            z: local.position.z,
            vx: local.velocity.x,
            vy: local.velocity.y,
            vz: local.velocity.z,
            yaw: local.yaw,
            pitch: local.pitch,
            activeWeapon: local.activeWeapon,
          });
        } catch {
          /* ignore send failure */
        }
      },
      sendStartMatch() {
        try {
          room.send('qv_start_match', {});
        } catch {
          /* ignore */
        }
      },
      sendHit(victimId: string, damage: number, weaponId: QuakeWeaponId) {
        try {
          room.send('qv_hit', { victimId, damage, weaponId });
        } catch {
          /* ignore */
        }
      },
      dispose() {
        void (room as Room<QuakeArenaState>).leave().catch(() => {});
      },
    };
  } catch {
    cancelled = true;
    if (joinedRoom) {
      void (joinedRoom as Room<QuakeArenaState>).leave().catch(() => {});
    }
    return createLocalHandle();
  }
}

function createLocalHandle(): ArenaNetworkHandle {
  return {
    modeLabel: 'SOLO · 3 BOTS',
    isOnline: false,
    sendState() {},
    sendStartMatch() {},
    sendHit() {},
    dispose() {},
  };
}
