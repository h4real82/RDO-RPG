import {
  functionDefinitionSchema,
  type FunctionDefinition,
  type FunctionType,
} from '@rdo-rpg/world-contracts';

export function createSittableFunction(
  id: string,
  properties: { seatCount?: number; height?: number } = {},
): FunctionDefinition {
  return {
    id,
    type: 'sittable',
    properties: {
      seatCount: properties.seatCount ?? 1,
      height: properties.height ?? 0.45,
    },
    states: {
      vacant: {
        label: 'Frei',
        isDefault: true,
        properties: { occupied: false },
      },
      occupied: {
        label: 'Besetzt',
        isDefault: false,
        properties: { occupied: true },
      },
    },
    quirks: [],
  };
}

export function createStorageFunction(
  id: string,
  properties: { capacity?: number; locked?: boolean; inventoryType?: string } = {},
): FunctionDefinition {
  return {
    id,
    type: 'storage',
    properties: {
      capacity: properties.capacity ?? 20,
      inventoryType: properties.inventoryType ?? 'wardrobe',
    },
    states: {
      closed: {
        label: 'Geschlossen',
        isDefault: true,
        properties: { open: false, locked: properties.locked ?? false },
      },
      open: {
        label: 'Geöffnet',
        isDefault: false,
        properties: { open: true, locked: false },
      },
    },
    quirks: ['creaking_hinge'],
  };
}

export function createLightFunction(
  id: string,
  properties: { intensity?: number; color?: string; radius?: number } = {},
): FunctionDefinition {
  return {
    id,
    type: 'light',
    properties: {
      intensity: properties.intensity ?? 1.0,
      color: properties.color ?? '#ffdd99',
      radius: properties.radius ?? 6.0,
    },
    states: {
      on: {
        label: 'Eingeschaltet',
        isDefault: true,
        properties: { lit: true },
      },
      off: {
        label: 'Ausgeschaltet',
        isDefault: false,
        properties: { lit: false },
      },
    },
    quirks: ['flickering_flame'],
  };
}

export function createMediaFunction(
  id: string,
  properties: { channel?: string; volume?: number; defaultOn?: boolean } = {},
): FunctionDefinition {
  return {
    id,
    type: 'media',
    properties: {
      channel: properties.channel ?? 'classic_western',
      volume: properties.volume ?? 0.8,
    },
    states: {
      off: {
        label: 'Ausgeschaltet',
        isDefault: !properties.defaultOn,
        properties: { playing: false },
      },
      on: {
        label: 'Wiedergabe aktiv',
        isDefault: !!properties.defaultOn,
        properties: { playing: true },
      },
    },
    quirks: [],
  };
}

export function createMinigameFunction(
  id: string,
  properties: { gameId: string; variantId?: string; maxPlayers?: number },
): FunctionDefinition {
  return {
    id,
    type: 'minigame',
    properties: {
      gameId: properties.gameId,
      variantId: properties.variantId ?? 'default',
      maxPlayers: properties.maxPlayers ?? 4,
    },
    states: {
      idle: {
        label: 'Tisch frei',
        isDefault: true,
        properties: { active: false },
      },
      running: {
        label: 'Spiel läuft',
        isDefault: false,
        properties: { active: true },
      },
    },
    quirks: [],
  };
}

export function createDoorFunction(
  id: string,
  properties: { leadsTo?: string; locked?: boolean; keyRequired?: string } = {},
): FunctionDefinition {
  return {
    id,
    type: 'door',
    properties: {
      leadsTo: properties.leadsTo ?? '',
      keyRequired: properties.keyRequired ?? '',
    },
    states: {
      closed: {
        label: 'Geschlossen',
        isDefault: true,
        properties: { open: false, locked: properties.locked ?? false },
      },
      open: {
        label: 'Offen',
        isDefault: false,
        properties: { open: true, locked: false },
      },
    },
    quirks: ['creaking_hinge'],
  };
}

export function createCustomFunction(
  id: string,
  type: FunctionType,
  properties: Record<string, unknown> = {},
  quirks: string[] = [],
): FunctionDefinition {
  return {
    id,
    type,
    properties,
    states: {
      default: {
        label: 'Standard',
        isDefault: true,
        properties: {},
      },
    },
    quirks,
  };
}

export function validateFunctionDefinition(data: unknown): { valid: boolean; errors: string[] } {
  const result = functionDefinitionSchema.safeParse(data);
  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  return {
    valid: true,
    errors: [],
  };
}
