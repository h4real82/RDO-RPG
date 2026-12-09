import { projectNpcTrack, sampleNpcPatrol, TACTICAL_NPC_PATROLS, type NpcPatrolRoute, type NpcTrack } from '@rdo-rpg/shared';

interface RoomNpcSource {
  routes: readonly NpcPatrolRoute[];
  tracks: readonly NpcTrack[];
  serverTimeMs: number;
}

export interface TacticalNpcSample {
  route: NpcPatrolRoute;
  track: NpcTrack;
  source: 'room' | 'solo';
}

export interface TacticalNpcMarker extends TacticalNpcSample {
  y: number;
}

export class TacticalNpcLayer {
  private localTimeMs = 0;
  private readonly localEpochs = new Map<string, number>();

  advanceLocal(deltaSeconds: number, isActive: (id: string) => boolean): void {
    this.localTimeMs += deltaSeconds * 1000;
    for (const { npcId } of TACTICAL_NPC_PATROLS) {
      if (!isActive(npcId)) this.localEpochs.delete(npcId);
      else if (!this.localEpochs.has(npcId)) this.localEpochs.set(npcId, this.localTimeMs - deltaSeconds * 1000);
    }
  }

  resetLocal(): void {
    this.localEpochs.clear();
  }

  sampleSolo(): TacticalNpcSample[] {
    return TACTICAL_NPC_PATROLS.flatMap(route => {
      const start = this.localEpochs.get(route.npcId);
      return start === undefined ? [] : [{ route, track: sampleNpcPatrol(route, start, this.localTimeMs), source: 'solo' }];
    });
  }

  sampleRoom(source: RoomNpcSource | undefined): TacticalNpcSample[] {
    if (!source) return [];
    return source.routes.flatMap(route => {
      const track = source.tracks.find(entry => entry.npcId === route.npcId);
      const projected = track && projectNpcTrack(track, route, source.serverTimeMs);
      return projected ? [{ route, track: projected, source: 'room' }] : [];
    });
  }
}
