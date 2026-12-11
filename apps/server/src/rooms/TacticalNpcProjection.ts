import { projectNpcTrack, sampleNpcPatrol, type NpcPatrolRoute, type NpcTrack, type TacticalPatch } from '@rdo-rpg/shared';

const REFRESH_MS = 2_000;

export class TacticalNpcProjection {
  private readonly active = new Map<string, NpcTrack>();

  constructor(readonly routes: readonly NpcPatrolRoute[], private readonly clock: () => number = Date.now) {}

  tick(isActive: (id: string) => boolean = () => true): TacticalPatch[] {
    const now = this.clock();
    const changes: TacticalPatch[] = [];
    for (const route of this.routes) {
      const last = this.active.get(route.npcId);
      if (!isActive(route.npcId)) {
        if (this.active.delete(route.npcId)) changes.push({ op: 'remove', id: route.npcId });
        continue;
      }
      const track = sampleNpcPatrol(route, last?.startedAtMs ?? now, now);
      if (last && last.action === track.action && last.segmentIndex === track.segmentIndex
        && now - last.serverTimeMs < REFRESH_MS) continue;
      this.active.set(route.npcId, track);
      changes.push({ op: 'upsert', entry: track });
    }
    return changes;
  }

  snapshot(now = this.clock()): NpcTrack[] {
    return this.routes.flatMap(route => {
      const active = this.active.get(route.npcId);
      const current = active && projectNpcTrack(active, route, now);
      return current ? [current] : [];
    });
  }
}
