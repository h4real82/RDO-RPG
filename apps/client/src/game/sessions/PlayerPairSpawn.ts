import type { PlayerPosition } from '../player/PlayerController';
import type { MountFootprint, PlayerPairSpawn } from '@rdo-rpg/shared';

interface SpawnTerrain {
  stand(point: PlayerPosition): PlayerPosition | undefined;
  height(x: number, z: number, referenceY: number): number | undefined;
  clear(point: PlayerPosition, footprint: MountFootprint): boolean;
  reachable(from: PlayerPosition, to: PlayerPosition): boolean;
  available?(pair: PlayerPairSpawn): boolean;
}

const sides = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
const maxGrade = .25;

export function findPlayerPairSpawn(candidates: readonly PlayerPosition[], footprint: MountFootprint, terrain: SpawnTerrain) {
  for (const candidate of candidates) {
    const player = terrain.stand(candidate);
    if (!player) continue;
    for (const extra of [.75, 1.5, 2.5]) {
      for (const [dx, dz] of sides) {
        const x = player.x + dx * (footprint.halfWidth + extra);
        const z = player.z + dz * (footprint.halfLength + extra);
        const y = terrain.height(x, z, player.y);
        if (y === undefined || Math.abs(y - player.y) > .45) continue;
        const mount = { x, y, z };
        if (!terrain.clear(mount, footprint)) continue;
        const supported = [-1, 0, 1].every(horizontal => [-1, 0, 1].every(vertical => {
          const height = terrain.height(x + horizontal * footprint.halfWidth, z + vertical * footprint.halfLength, y);
          return height !== undefined && Math.abs(height - y) <= maxGrade;
        }));
        const pair = { player, mount, footprint };
        if (supported && terrain.reachable(player, { ...mount }) && terrain.available?.(pair) !== false) return pair;
      }
    }
  }
  return undefined;
}
