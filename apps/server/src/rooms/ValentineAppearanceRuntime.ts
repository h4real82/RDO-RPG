import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CharacterVariantRegistry, isCharacterVariantUrl,
  type CharacterVariant, type CharacterVariantOccupancy,
} from '@rdo-rpg/shared';

export const variantRepositoryRoot = resolve(__dirname, '../../../..');

interface InventoryEntry {
  id: string;
  path: string;
  category: string;
  status: string;
  sha256: string;
  parentModelId?: string;
  variantId?: string;
  thumbnail?: { path: string };
}

export function readValentineVariants(): CharacterVariant[] {
  try {
    const { assets } = JSON.parse(readFileSync(resolve(variantRepositoryRoot, 'data/runtime/catalog/glb-inventory.json'), 'utf8')) as { assets: InventoryEntry[] };
    const entries = new Map(assets.map(entry => [entry.id, entry]));
    return assets.flatMap(entry => {
      const parent = entry.parentModelId && entries.get(entry.parentModelId);
      if (!parent || parent.category !== 'character' || parent.status !== 'approved' || entry.status !== 'approved'
        || !entry.thumbnail || !entry.variantId || !/^[a-f0-9]{64}$/.test(entry.sha256)) return [];
      const url = '/' + entry.path.replace(/^apps\/client\/public\//, '');
      const thumbnailUrl = '/' + entry.thumbnail.path.replace(/^apps\/client\/public\//, '');
      const baseUrl = '/' + parent.path.replace(/^data\//, '').replace(/^apps\/client\/public\//, '');
      if (!isCharacterVariantUrl(url) || thumbnailUrl !== url.replace(/\.glb$/, '.webp') || !baseUrl.startsWith('/runtime/')) return [];
      return [{
        baseModelId: parent.id, variantId: entry.variantId, baseUrl, url, thumbnailUrl, sha256: entry.sha256,
        kind: baseUrl.startsWith('/runtime/player-models/characters/') ? 'player' : 'npc',
      }];
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[Valentine] Character catalog is unavailable', error);
    return [];
  }
}

class ValentineAppearanceRoom {
  readonly registry: CharacterVariantRegistry;
  private readonly npcOwners = new Map<string, Set<string>>();

  constructor(variants: CharacterVariant[]) {
    this.registry = new CharacterVariantRegistry(variants);
  }

  reserveNpc(sessionId: string, actor: unknown, baseUrl: unknown): string | null | undefined {
    if (typeof actor !== 'string' || !/^[a-z0-9/:_-]{1,140}$/i.test(actor) || typeof baseUrl !== 'string') return null;
    if (!this.registry.supports(baseUrl, 'npc')) return undefined;
    const entityId = 'npc:' + actor;
    const current = this.registry.snapshot().find(item => item.entityId === entityId);
    if (current && current.variant.baseUrl !== baseUrl) return null;
    const variant = this.registry.reserve(entityId, baseUrl, 'npc');
    if (!variant) {
      console.warn('[Valentine] NPC appearance pool exhausted', { actor, baseUrl });
      return null;
    }
    const owners = this.npcOwners.get(entityId) ?? new Set<string>();
    owners.add(sessionId);
    this.npcOwners.set(entityId, owners);
    return variant.url;
  }

  release(sessionId: string): void {
    this.registry.release('player:' + sessionId);
    for (const [entityId, owners] of this.npcOwners) {
      owners.delete(sessionId);
      if (owners.size) continue;
      this.npcOwners.delete(entityId);
      this.registry.release(entityId);
    }
  }
}

const rooms = new Map<string, ValentineAppearanceRoom>();

export function openValentineAppearanceRoom(roomId: string): ValentineAppearanceRoom | undefined {
  const variants = readValentineVariants();
  if (!variants.length) return undefined;
  const room = new ValentineAppearanceRoom(variants);
  rooms.set(roomId, room);
  return room;
}

export function closeValentineAppearanceRoom(roomId: string): void {
  rooms.delete(roomId);
}

export function listValentineAppearanceRooms(): { roomId: string; occupancy: CharacterVariantOccupancy[] }[] {
  return [...rooms].map(([roomId, room]) => ({ roomId, occupancy: room.registry.snapshot() }));
}

export function refreshValentineAppearanceRooms(variants: CharacterVariant[]): void {
  for (const room of rooms.values()) room.registry.addVariants(variants);
}
