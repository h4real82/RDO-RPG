import {
  interactionDefinitionSchema,
  type InteractionDefinition,
  type ApproachAnchor,
} from '@rdo-rpg/world-contracts';
import type { Position } from '../buildings/BuildingTypes';

export const ALLOWED_ACTION_IDS = [
  'hotel-wardrobe-open',
  'hotel-nightstand-search',
  'hotel-tv-toggle',
  'hotel-tv-chair-use',
  'hotel-upper-sofa-use',
  'hotel-bedroom-picture-view',
  'hotel-lounge-picture-view',
  'hotel-bed-use',
  'hotel-bath-wash',
  'hotel-whirlpool-use',
  'hotel-trophy-inspect',
  'hotel-herbs-inspect',
  'hotel-window-look',
  'hotel-desk-search',
  'hotel-stove-warm',
  'hotel-door-enter',
] as const;

export type AllowedActionId = typeof ALLOWED_ACTION_IDS[number];

export const ALLOWED_PLAYBOOK_IDS = [
  'inspect_prop',
  'open_container',
  'toggle_media',
  'sit_furniture',
  'rest_bed',
  'wash_basin',
  'whirlpool_relax',
  'look_window',
  'poker-session-v1',
  'blackjack-session-v1',
  'five-finger-fillet-v1',
  'horseshoe-toss-v1',
  'arm-wrestling-v1',
] as const;

export type AllowedPlaybookId = typeof ALLOWED_PLAYBOOK_IDS[number];

const DANGEROUS_PATTERNS = [
  /<script/i,
  /<\/script/i,
  /javascript:/i,
  /\beval\s*\(/i,
  /\bFunction\s*\(/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
  /\bdocument\./i,
  /\bwindow\./i,
  /\blocation\./i,
];

function containsDangerousScript(value: unknown): boolean {
  if (typeof value === 'string') {
    return DANGEROUS_PATTERNS.some((pattern) => pattern.test(value));
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsDangerousScript(item));
  }
  if (value && typeof value === 'object') {
    return Object.values(value).some((v) => containsDangerousScript(v));
  }
  return false;
}

export function validateInteraction(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (containsDangerousScript(data)) {
    errors.push('Sicherheits-Gate: Skripte oder ausführbarer Code sind strikt verboten.');
    return { valid: false, errors };
  }

  const parseResult = interactionDefinitionSchema.safeParse(data);
  if (!parseResult.success) {
    for (const issue of parseResult.error.issues) {
      errors.push(`${issue.path.join('.')}: ${issue.message}`);
    }
    return { valid: false, errors };
  }

  const interaction = parseResult.data;

  if (!ALLOWED_ACTION_IDS.includes(interaction.actionId as AllowedActionId)) {
    errors.push(`Aktion "${interaction.actionId}" ist nicht in der Allowlist zulässiger Aktionen.`);
  }

  if (interaction.playbookId && !ALLOWED_PLAYBOOK_IDS.includes(interaction.playbookId as AllowedPlaybookId)) {
    errors.push(`Playbook "${interaction.playbookId}" ist nicht in der Allowlist zulässiger Playbooks.`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface ComputeApproachAnchorOptions {
  position: Position;
  size: Position;
  yaw?: number;
  floorY?: number;
  distanceOffset?: number;
  tolerance?: number;
}

/**
 * Computes an approach anchor centered in front of the object's front face on floor level,
 * facing the object (frontal yaw) with tolerance.
 */
export function computeApproachAnchor(options: ComputeApproachAnchorOptions): ApproachAnchor {
  const {
    position,
    size,
    yaw = 0,
    floorY = position.y,
    distanceOffset = 0.5,
    tolerance = 0.35,
  } = options;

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

/**
 * Creates a default, schema-compliant InteractionDefinition for an object.
 */
export function createDefaultInteraction(
  targetObjectId: string,
  actionId: AllowedActionId,
  label: string,
  position: Position,
  size: Position,
  yaw = 0,
  floorY = position.y,
  playbookId?: AllowedPlaybookId,
): InteractionDefinition {
  const approach = computeApproachAnchor({
    position,
    size,
    yaw,
    floorY,
  });

  return {
    id: `interaction-${targetObjectId}`,
    actionId,
    playbookId,
    label,
    triggerGeometry: {
      type: 'radius',
      position: { ...position },
      radius: 1.5,
      height: 2.0,
    },
    entryArea: {
      footprint: [
        [position.x - 1, position.z - 1],
        [position.x + 1, position.z - 1],
        [position.x + 1, position.z + 1],
        [position.x - 1, position.z + 1],
      ],
      floorY,
    },
    approachAnchor: approach,
    parameters: {},
    targetObjectId,
  };
}
