import { z } from 'zod';
import { DraftRevision, draftRevisionSchema } from './drafts.js';
import { ObjectPlacement } from './objects.js';
import { InteractionDefinition } from './interactions.js';

// --- Legacy RoomDraft v1 Types & Schema ---

export interface LegacyPosition {
  x: number;
  y: number;
  z: number;
}

export interface LegacyRoomDraftChangeMove {
  id: string;
  source: string;
  position: LegacyPosition;
  yaw: number;
  size: LegacyPosition;
}

export interface LegacyRoomDraftChangeRemove {
  id: string;
  remove: true;
}

export type LegacyRoomDraftChange = LegacyRoomDraftChangeMove | LegacyRoomDraftChangeRemove;

export interface LegacyRoomDraftV1 {
  schemaVersion: 1;
  buildingId: string;
  floorId: string;
  baseRevision: string;
  changes: LegacyRoomDraftChange[];
}

export const legacyRoomDraftSchema = z.object({
  schemaVersion: z.literal(1),
  buildingId: z.string().min(1),
  floorId: z.string().min(1),
  baseRevision: z.string().min(1),
  changes: z.array(
    z.union([
      z.object({
        id: z.string().min(1),
        source: z.string().min(1),
        position: z.object({
          x: z.number().finite(),
          y: z.number().finite(),
          z: z.number().finite(),
        }),
        yaw: z.number().finite(),
        size: z.object({
          x: z.number().finite(),
          y: z.number().finite(),
          z: z.number().finite(),
        }),
      }),
      z.object({
        id: z.string().min(1),
        remove: z.literal(true),
      }),
    ]),
  ),
});

export const LEGACY_ACTION_BY_FIXTURE: Record<string, { actionId: string; label: string }> = {
  'deluxe-wardrobe': { actionId: 'hotel-wardrobe-open', label: 'Kleiderschrank' },
  'deluxe-nightstand': { actionId: 'hotel-nightstand-search', label: 'Nachttisch' },
  'room-dresser': { actionId: 'hotel-tv-toggle', label: 'Kommode' },
  'room-armchair': { actionId: 'hotel-tv-chair-use', label: 'Sessel' },
  'hotel-upper-sofa': { actionId: 'hotel-upper-sofa-use', label: 'Sofa' },
  'hotel-upper-picture': { actionId: 'hotel-bedroom-picture-view', label: 'Gemälde Schlafzimmer' },
  'hotel-upper-lounge-picture': { actionId: 'hotel-lounge-picture-view', label: 'Gemälde Lounge' },
};

export const LEGACY_STORAGE_KEYS = [
  'rdo-world-editor-draft-hotel-upper',
  'rdo-room-editor-hotel-upper-v4',
  'rdo-room-editor-hotel-upper',
] as const;

export interface ComputeApproachAnchorParams {
  position: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  yaw?: number;
  floorY?: number;
  distanceOffset?: number;
  tolerance?: number;
}

/**
 * Computes an approach anchor centered in front of the object's front face at floor height,
 * facing the object with front-facing yaw.
 */
export function computeApproachAnchor(params: ComputeApproachAnchorParams): {
  position: { x: number; y: number; z: number };
  yaw: number;
  tolerance: number;
} {
  const {
    position,
    size,
    yaw = 0,
    floorY = position.y,
    distanceOffset = 0.5,
    tolerance = 0.35,
  } = params;

  const forwardDist = (size.z ?? 1) / 2 + distanceOffset;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);

  const anchorX = position.x + forwardDist * sin;
  const anchorZ = position.z + forwardDist * cos;

  let facingYaw = (yaw + Math.PI) % (2 * Math.PI);
  if (facingYaw > Math.PI) facingYaw -= 2 * Math.PI;
  if (facingYaw < -Math.PI) facingYaw += 2 * Math.PI;

  return {
    position: {
      x: anchorX,
      y: floorY,
      z: anchorZ,
    },
    yaw: facingYaw === 0 ? 0 : facingYaw,
    tolerance,
  };
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // Fallback below
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Checks whether the input object conforms to the legacy RoomDraft v1 format.
 */
export function isLegacyRoomDraft(data: unknown): data is LegacyRoomDraftV1 {
  try {
    return legacyRoomDraftSchema.safeParse(data).success;
  } catch {
    return false;
  }
}

/**
 * Resolves legacy buildingId and floorId into a standardized WorldTarget ID.
 * Example: buildingId='hotel', floorId='upper' => 'valentine:hotel:upper'
 */
export function resolveLegacyTargetId(buildingId: string, floorId: string): string {
  return `valentine:${buildingId}:${floorId}`;
}

export interface ConvertLegacyParams {
  legacy: LegacyRoomDraftV1;
  id?: string;
  draftId?: string;
  userId?: string;
  displayName?: string;
  role?: string;
  createdAt?: string;
}

/**
 * Converts a legacy RoomDraft v1 into an immutable, validated DraftRevision.
 * Preserves all fixtures, positions, and automatically reconstructs interactions with approachAnchors.
 */
export function convertLegacyRoomDraftToRevision(params: ConvertLegacyParams): DraftRevision {
  const {
    legacy,
    id = generateUuid(),
    draftId = `draft-${legacy.buildingId}-${legacy.floorId}`,
    userId = 'legacy-migration',
    displayName = 'Legacy RoomDraft Migrator',
    role = 'modeler',
    createdAt = new Date().toISOString(),
  } = params;

  const targetId = resolveLegacyTargetId(legacy.buildingId, legacy.floorId);

  const addedPlacements: ObjectPlacement[] = [];
  const updatedPlacements: ObjectPlacement[] = [];
  const removedPlacements: string[] = [];
  const addedInteractions: InteractionDefinition[] = [];

  for (const change of legacy.changes) {
    if ('remove' in change && change.remove === true) {
      removedPlacements.push(change.id);
      continue;
    }

    if (!('remove' in change)) {
      const isNew = change.id.startsWith('entwurf-');
      const catalogSource = change.source || change.id;
      const catalogId = catalogSource.startsWith('catalog:')
        ? catalogSource
        : `catalog:furniture:${catalogSource}`;

      const placement: ObjectPlacement = {
        id: change.id,
        catalogId,
        position: { x: change.position.x, y: change.position.y, z: change.position.z },
        yaw: change.yaw ?? 0,
        size: { x: change.size.x, y: change.size.y, z: change.size.z },
        elevation: change.position.y,
        targetId,
        materialAssignments: {},
        collisionProfile: 'solid',
        wallMounted: false,
        keepOpaque: false,
        provenance: {
          source: 'authored-gameplay',
        },
        classification: 'authored-gameplay',
      };

      if (isNew) {
        addedPlacements.push(placement);
      } else {
        updatedPlacements.push(placement);
      }

      // Check if this fixture has an associated interaction
      const actionMeta = LEGACY_ACTION_BY_FIXTURE[change.id] || LEGACY_ACTION_BY_FIXTURE[change.source];
      if (actionMeta) {
        const anchor = computeApproachAnchor({
          position: change.position,
          size: change.size,
          yaw: change.yaw ?? 0,
          floorY: change.position.y,
        });

        const interaction: InteractionDefinition = {
          id: `interaction-${change.id}`,
          actionId: actionMeta.actionId,
          label: actionMeta.label,
          triggerGeometry: {
            type: 'radius',
            position: { x: change.position.x, y: change.position.y, z: change.position.z },
            radius: 1.5,
            height: 2.0,
          },
          entryArea: {
            footprint: [
              [change.position.x - 1, change.position.z - 1],
              [change.position.x + 1, change.position.z - 1],
              [change.position.x + 1, change.position.z + 1],
              [change.position.x - 1, change.position.z + 1],
            ],
            floorY: change.position.y,
          },
          approachAnchor: anchor,
          parameters: {},
          targetObjectId: change.id,
        };
        addedInteractions.push(interaction);
      }
    }
  }

  const revision: DraftRevision = {
    id,
    draftId,
    targetId,
    revisionNumber: 1,
    baseRevision: legacy.baseRevision,
    author: {
      userId,
      displayName,
      role,
    },
    createdAt,
    status: 'draft',
    changes: {
      placements: {
        added: addedPlacements,
        updated: updatedPlacements,
        removed: removedPlacements,
      },
      geometry: undefined,
      interactions: addedInteractions.length > 0 ? {
        added: addedInteractions,
        updated: [],
        removed: [],
      } : undefined,
    },
    validationResult: {
      valid: true,
      errors: [],
      warnings: [],
      checkedAt: createdAt,
    },
  };

  return draftRevisionSchema.parse(revision);
}

/**
 * Exports a DraftRevision back into the legacy RoomDraft v1 format.
 * Provides backwards compatibility for legacy client test suites or exports.
 */
export function exportDraftRevisionToLegacyRoomDraft(revision: Pick<DraftRevision, 'targetId' | 'changes' | 'baseRevision'>): LegacyRoomDraftV1 {
  // Parse targetId e.g. "valentine:hotel:upper" or "hotel:upper"
  const parts = revision.targetId.split(':');
  let buildingId = 'hotel';
  let floorId = 'upper';

  if (parts.length >= 3) {
    buildingId = parts[1];
    floorId = parts[2];
  } else if (parts.length === 2) {
    buildingId = parts[0];
    floorId = parts[1];
  } else if (parts.length === 1 && parts[0]) {
    buildingId = parts[0];
  }

  const changes: LegacyRoomDraftChange[] = [];

  // Export placements
  const allPlacements = [
    ...(revision.changes.placements?.added ?? []),
    ...(revision.changes.placements?.updated ?? []),
  ];

  for (const placement of allPlacements) {
    const rawSource = placement.catalogId.replace(/^catalog:furniture:/, '');
    changes.push({
      id: placement.id,
      source: rawSource || placement.id,
      position: {
        x: placement.position.x,
        y: placement.position.y,
        z: placement.position.z,
      },
      yaw: placement.yaw,
      size: {
        x: placement.size.x,
        y: placement.size.y,
        z: placement.size.z,
      },
    });
  }

  for (const removedId of revision.changes.placements?.removed ?? []) {
    changes.push({
      id: removedId,
      remove: true,
    });
  }

  return {
    schemaVersion: 1,
    buildingId,
    floorId,
    baseRevision: revision.baseRevision,
    changes,
  };
}

export interface LoadDraftResult {
  revision: DraftRevision;
  sourceKey: string;
  isLegacy: boolean;
  backupCreated?: boolean;
}

/**
 * Loads a draft from browser storage with fallback to legacy keys and automatic backup creation.
 */
export function loadDraftWithLegacyFallback(
  getStorageItem: (key: string) => string | null,
  setStorageItem?: (key: string, value: string) => void,
): LoadDraftResult | null {
  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      const raw = getStorageItem(key);
      if (!raw) continue;

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }

      // Check if it's already a new DraftRevision
      const revisionCheck = draftRevisionSchema.safeParse(parsed);
      if (revisionCheck.success) {
        return {
          revision: revisionCheck.data,
          sourceKey: key,
          isLegacy: false,
          backupCreated: false,
        };
      }

      // Check if it's a legacy RoomDraft v1
      if (isLegacyRoomDraft(parsed)) {
        const migrated = convertLegacyRoomDraftToRevision({ legacy: parsed });
        let backupCreated = false;

        if (typeof setStorageItem === 'function') {
          try {
            // Create backup of original legacy data
            setStorageItem(`${key}-backup-v1`, raw);
            // Write migrated draft revision to primary modern storage key
            setStorageItem(LEGACY_STORAGE_KEYS[0], JSON.stringify(migrated));
            backupCreated = true;
          } catch {
            // Defensive write protection
          }
        }

        return {
          revision: migrated,
          sourceKey: key,
          isLegacy: true,
          backupCreated,
        };
      }
    } catch {
      // Defensive fallback loop
      continue;
    }
  }

  return null;
}
