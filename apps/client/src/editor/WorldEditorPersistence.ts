import type { DraftChangeSet, RoomDefinition } from '@rdo-rpg/world-contracts';
import type { EditorPlacedObject } from './WorldEditorPlacementLayer';
import { fromContractPlacement, toContractPlacement } from './WorldEditorPlacementLayer';
import type { EditorRoomEntry } from './WorldEditorPanel';
import { getRoomDoorways, ROOM_PALETTE } from './WorldEditorRoomTool';

export interface EditorDraftSnapshot {
  targetId: string;
  buildingId: string | null;
  buildingName: string;
  floorId: string;
  rooms: EditorRoomEntry[];
  placements: EditorPlacedObject[];
  savedAt: string;
}

export interface PersistenceResult {
  source: 'server' | 'local';
  revision: string;
  message: string;
}

export interface LoadDraftResult {
  source: 'server' | 'local';
  revision: string;
  snapshot: EditorDraftSnapshot | null;
  message: string;
}

const LOCAL_DRAFT_PREFIX = 'rdo_we_draft_';

export function buildDraftId(targetId: string, buildingId: string | null, floorId: string): string {
  return `${targetId}:${buildingId ?? 'outdoor'}:${floorId}`;
}

export function buildLocalDraftKey(targetId: string, floorKey: string): string {
  return `${LOCAL_DRAFT_PREFIX}${targetId}:${floorKey}`;
}

export function roomsToContractDefinitions(
  rooms: readonly EditorRoomEntry[],
  floorId: string,
  buildingId: string | null
): RoomDefinition[] {
  return rooms.map(r => {
    const doorways = getRoomDoorways(r);
    const def: RoomDefinition = {
      id: r.id,
      numericId: r.numericId,
      name: r.name,
      category: 'generic',
      floorId,
      buildingId: buildingId ?? undefined,
      polygon: r.polygon.map(([x, y]) => [x, y] as [number, number]),
      colorHint: /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : ROOM_PALETTE[0],
      floorTexture: r.floorTexture
        ? {
            assetId: r.floorTexture.assetId,
            url: r.floorTexture.url,
            name: r.floorTexture.name,
            tileSize: Math.max(48, Math.min(256, r.floorTexture.tileSize)),
          }
        : undefined,
      doorways: doorways.length > 0
        ? doorways.map(d => ({ edgeIndex: d.edgeIndex, tStart: d.tStart, tEnd: d.tEnd }))
        : undefined,
      wallTextures: r.wallTextures && Object.keys(r.wallTextures).length > 0
        ? Object.fromEntries(
            Object.entries(r.wallTextures).map(([k, tex]) => [
              k,
              {
                assetId: tex.assetId,
                url: tex.url,
                name: tex.name,
                tileSize: Math.max(48, Math.min(256, tex.tileSize)),
              },
            ])
          )
        : undefined,
    };
    return def;
  });
}

export function contractDefinitionsToRooms(defs: readonly RoomDefinition[]): EditorRoomEntry[] {
  return defs.map((def, idx) => ({
    id: def.id,
    numericId: def.numericId,
    name: def.name,
    color: def.colorHint || ROOM_PALETTE[idx % ROOM_PALETTE.length],
    polygon: def.polygon && def.polygon.length >= 3
      ? def.polygon.map(([x, y]) => [x, y] as [number, number])
      : [[0, 0], [1, 0], [1, 1], [0, 1]],
    doorways: def.doorways ? def.doorways.map(d => ({ ...d })) : undefined,
    floorTexture: def.floorTexture
      ? {
          assetId: def.floorTexture.assetId,
          url: def.floorTexture.url,
          name: def.floorTexture.name || def.floorTexture.assetId,
          tileSize: def.floorTexture.tileSize,
        }
      : undefined,
    wallTextures: def.wallTextures
      ? Object.fromEntries(
          Object.entries(def.wallTextures).map(([k, tex]) => [
            k,
            {
              assetId: tex.assetId,
              url: tex.url,
              name: tex.name || tex.assetId,
              tileSize: tex.tileSize,
            },
          ])
        )
      : undefined,
  }));
}

export function buildDraftChangeSet(
  rooms: readonly EditorRoomEntry[],
  placements: readonly EditorPlacedObject[],
  floorId: string,
  buildingId: string | null
): DraftChangeSet {
  return {
    rooms: {
      definitions: roomsToContractDefinitions(rooms, floorId, buildingId),
    },
    placements: {
      added: placements.map(toContractPlacement),
      updated: [],
      removed: [],
    },
  };
}

export async function saveEditorDraft(
  snapshot: EditorDraftSnapshot,
  floorKey: string,
  baseRevision: string,
  fetchFn: typeof fetch = fetch
): Promise<PersistenceResult> {
  const localKey = buildLocalDraftKey(snapshot.targetId, floorKey);
  try {
    localStorage.setItem(localKey, JSON.stringify(snapshot));
  } catch {
    // Storage quota or unavailable in headless mode
  }

  const draftId = encodeURIComponent(buildDraftId(snapshot.targetId, snapshot.buildingId, snapshot.floorId));
  const changes = buildDraftChangeSet(snapshot.rooms, snapshot.placements, snapshot.floorId, snapshot.buildingId);

  try {
    const res = await fetchFn(`/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-rdo-request': '1',
      },
      body: JSON.stringify({
        baseRevision: baseRevision || 'rev-0',
        changes,
      }),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null) as { draft?: { id?: string; revisionNumber?: number } } | null;
      const nextRev = json?.draft?.revisionNumber ? `rev-${json.draft.revisionNumber}` : (json?.draft?.id ?? baseRevision);
      return {
        source: 'server',
        revision: nextRev,
        message: 'Entwurf auf dem Server gespeichert.',
      };
    }
    return {
      source: 'local',
      revision: baseRevision,
      message: `Lokal gespeichert (Server HTTP ${res.status}).`,
    };
  } catch {
    return {
      source: 'local',
      revision: baseRevision,
      message: 'Lokal gespeichert (Server nicht erreichbar).',
    };
  }
}

export async function loadEditorDraft(
  targetId: string,
  buildingId: string | null,
  floorId: string,
  floorKey: string,
  fetchFn: typeof fetch = fetch
): Promise<LoadDraftResult> {
  const draftId = encodeURIComponent(buildDraftId(targetId, buildingId, floorId));
  try {
    const res = await fetchFn(`/api/editor/drafts/${draftId}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json().catch(() => null) as {
        draft?: {
          revisionNumber?: number;
          createdAt?: string;
          changes?: DraftChangeSet;
        };
      } | null;
      const defs = json?.draft?.changes?.rooms?.definitions;
      const added = json?.draft?.changes?.placements?.added ?? [];
      if (defs && defs.length > 0) {
        const placements = added
          .map(fromContractPlacement)
          .filter((p): p is EditorPlacedObject => p !== null);
        return {
          source: 'server',
          revision: json?.draft?.revisionNumber ? `rev-${json.draft.revisionNumber}` : 'rev-1',
          snapshot: {
            targetId,
            buildingId,
            buildingName: '',
            floorId,
            rooms: contractDefinitionsToRooms(defs),
            placements,
            savedAt: json?.draft?.createdAt ?? new Date().toISOString(),
          },
          message: 'Entwurf vom Server geladen.',
        };
      }
    }
  } catch {
    // Fall back to localStorage below
  }

  try {
    const raw = localStorage.getItem(buildLocalDraftKey(targetId, floorKey));
    if (!raw) {
      return {
        source: 'local',
        revision: 'rev-0',
        snapshot: null,
        message: 'Kein gespeicherter Entwurf für diesen Bereich vorhanden.',
      };
    }
    const parsed = JSON.parse(raw) as Partial<EditorDraftSnapshot>;
    if (!Array.isArray(parsed.rooms) || parsed.rooms.length === 0) {
      return {
        source: 'local',
        revision: 'rev-0',
        snapshot: null,
        message: 'Entwurf enthält keine Räume.',
      };
    }
    return {
      source: 'local',
      revision: 'rev-0',
      snapshot: {
        targetId,
        buildingId: parsed.buildingId ?? buildingId,
        buildingName: parsed.buildingName ?? '',
        floorId: parsed.floorId ?? floorId,
        rooms: parsed.rooms,
        placements: Array.isArray(parsed.placements) ? parsed.placements : [],
        savedAt: parsed.savedAt ?? new Date().toISOString(),
      },
      message: 'Entwurf lokal geladen.',
    };
  } catch {
    return {
      source: 'local',
      revision: 'rev-0',
      snapshot: null,
      message: 'Entwurf konnte nicht gelesen werden.',
    };
  }
}
