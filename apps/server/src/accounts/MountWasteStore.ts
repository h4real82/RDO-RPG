import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPlayableBoundary, VALENTINE_BOUNDARY } from '@rdo-rpg/world-contracts';
import type { MountWasteMarker } from '@rdo-rpg/shared';
import type { Db } from './AccountStore';

const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);
export const isMountWasteId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);

export function parseMountWasteMarker(input: unknown, ownerId: string): MountWasteMarker | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const { id, position } = input as Partial<MountWasteMarker>;
  if (!isMountWasteId(id) || !position || ![position.x, position.y, position.z].every(Number.isFinite)
    || position.y < 50 || position.y > 250 || !boundary.allowsMove(position, position)) return undefined;
  return { id: id.toLowerCase(), ownerId, position: { x: position.x, y: position.y, z: position.z } };
}

export async function ensureMountWasteSchema(db: Db): Promise<void> {
  const migration = await readFile(resolve(__dirname, '../../migrations/20261127060000_mount_waste.sql'), 'utf8');
  await db.query(migration);
}

export class MountWasteStore {
  constructor(private readonly db: Db) {}

  async list(scope: string): Promise<MountWasteMarker[]> {
    const { rows } = await this.db.query(
      'select id,owner_id,x,y,z from public.mount_waste where world_scope=$1 and removed_at is null order by created_at,id',
      [scope],
    );
    return rows.map(row => ({ id: row.id, ownerId: row.owner_id, position: { x: row.x, y: row.y, z: row.z } }));
  }

  async add(scope: string, marker: MountWasteMarker): Promise<boolean> {
    const { x, y, z } = marker.position;
    const result = await this.db.query(
      'insert into public.mount_waste(world_scope,id,owner_id,x,y,z) values($1,$2,$3,$4,$5,$6) on conflict do nothing returning id',
      [scope, marker.id, marker.ownerId, x, y, z],
    );
    return result.rows.length === 1;
  }

  async clean(scope: string, id: string): Promise<boolean> {
    const result = await this.db.query(
      'update public.mount_waste set removed_at=clock_timestamp() where world_scope=$1 and id=$2 and removed_at is null returning id',
      [scope, id],
    );
    return result.rows.length === 1;
  }
}
