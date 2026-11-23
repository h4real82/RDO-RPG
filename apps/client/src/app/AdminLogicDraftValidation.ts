import { DEFAULT_TOWN_SIMULATION_STATE, type TownSimulationState } from '@rdo-rpg/shared';
import type { AdminLogicDraftPayload } from './AdminLogicStore';

export const ADMIN_LOGIC_DRAFT_VERSION = 2;

type Check = (value: unknown) => boolean;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function shape(fields: Record<string, Check>): Check {
  return value => record(value) && Object.entries(fields).every(([key, check]) => check(value[key]));
}

function list(check: Check): Check {
  return value => Array.isArray(value) && value.every(check);
}

function optional(check: Check): Check {
  return value => value === undefined || check(value);
}

function oneOf(...values: string[]): Check {
  return value => typeof value === 'string' && values.includes(value);
}

const text = (value: unknown): value is string => typeof value === 'string';
const flag: Check = value => typeof value === 'boolean';
const finite: Check = value => typeof value === 'number' && Number.isFinite(value);
const nonnegative: Check = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const percent: Check = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
const optionalText = optional(text);
const strings = list(text);
const nullableText: Check = value => value === null || text(value);
const position = shape({ x: finite, y: finite, z: finite });
const percentageMap: Check = value => record(value) && Object.values(value).every(percent);

const police = shape({
  protectionLevel: percent,
  respawnLadderMinutes: value => Array.isArray(value) && value.length > 0 &&
    value.every(step => typeof step === 'number' && Number.isFinite(step) && step > 0),
  officers: list(shape({
    id: text, name: text, badgeNumber: text, routeId: text, position,
    status: oneOf('active', 'dead', 'respawning'),
    deathCount: nonnegative,
    currentLadderIndex: value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0,
    respawnRemainingSec: nonnegative,
    activeServiceSecondsWithoutIncident: nonnegative,
    peaceRadiusMeters: nonnegative,
  })),
});

const chaos = shape({
  chaosLevel: percent,
  activeSpecialFigures: strings,
  penalties: shape({
    policePenalty: nonnegative, drunkNpcPenalty: nonnegative,
    aggressiveNpcPenalty: nonnegative, specialFiguresPenalty: nonnegative,
  }),
});

const buildings = shape({
  buildingHealth: percentageMap,
  buildingCleanliness: percentageMap,
  repairQueue: list(shape({
    ticketId: text, buildingId: text, queuedAtTimestamp: nonnegative,
    healthWhenQueued: percent, targetHealth: percent, status: oneOf('queued', 'in_progress', 'completed'),
  })),
  repairTeam: shape({
    activeTicketId: nullableText, workProgressSeconds: nonnegative, requiredSeconds: nonnegative,
    status: oneOf('idle', 'repairing', 'traveling'),
    workers: list(shape({
      id: text, name: text, role: oneOf('carpenter', 'foreman', 'helper'), assetSlug: text,
    })),
  }),
});

const trade = shape({
  tradeIndex: percent,
  deliveryWagon: shape({
    status: oneOf('idle', 'en_route', 'unloading'), currentRoute: text,
    nextDeliverySeconds: nonnegative, destinationShop: text, cargoTypes: strings,
  }),
  trainDelivery: shape({
    status: oneOf('waiting', 'arriving', 'unloading_station', 'departed'), nextTrainSeconds: finite,
    unloadingDurationSeconds: nonnegative, unloadingRemainingSeconds: finite, cargoManifest: strings,
  }),
  prices: shape({ regularGoodsMultiplier: nonnegative, contrabandMultiplier: nonnegative }),
});

const social = shape({
  socialHarmony: percent,
  trainPassengersQueue: nonnegative,
  drunkCount: nonnegative,
  aggressiveCount: nonnegative,
  aggressionThreshold: percent,
  venueVisitors: shape({ smithfieldsSaloon: nonnegative, keanesSaloon: nonnegative, cinemaTent: nonnegative }),
});

const cleanliness = shape({
  townCleanliness: percent,
  corpseCount: nonnegative,
  dirtyDishesCount: nonnegative,
  verminCount: nonnegative,
  corpseQueue: list(shape({
    ticketId: text, corpseId: text, location: position, queuedAtTimestamp: nonnegative,
    status: oneOf('pending', 'in_transit', 'collected'),
  })),
  undertaker: shape({
    id: text, name: text, status: oneOf('idle', 'hauling', 'disposing'), activeTicketId: nullableText,
  }),
});

const townState = shape({
  version: value => value === DEFAULT_TOWN_SIMULATION_STATE.version,
  timestamp: nonnegative,
  police, chaos, buildings, trade, social, cleanliness,
});

function isTownState(value: unknown): value is TownSimulationState {
  if (!townState(value)) return false;
  const { police } = value as TownSimulationState;
  return police.officers.every(officer => officer.currentLadderIndex < police.respawnLadderMinutes.length);
}

const implementedOrPlanned = oneOf('implemented', 'planned');
const logicNode = shape({
  id: text, graphId: text, title: text, nodeType: oneOf('trigger', 'condition', 'action', 'state', 'npc_spawn'),
  implementationStatus: oneOf('implemented', 'planned', 'in_progress'),
  description: optionalText, assetId: optionalText, position: optional(shape({ x: finite, y: finite })),
  config: shape({
    minRange: optional(finite), maxRange: optional(finite), eventTriggers: optional(strings), params: optional(record),
    situational: optional(shape({ isSituational: flag, isActiveInContext: flag, context: text })),
  }),
  connections: list(shape({ targetNodeId: text, port: text, type: optionalText })),
  createdAt: text, updatedAt: text,
});

const logicValue: Check = value => text(value) || flag(value) || finite(value);

const logicObject = shape({
  id: text, name: text, assetId: optionalText, description: text, associatedNodeIds: optional(strings),
  category: oneOf('prop', 'furniture', 'character', 'vehicle', 'system', 'environmental'),
  implementationStatus: implementedOrPlanned, createdAt: text, updatedAt: text,
  properties: list(shape({
    key: text, label: text, type: oneOf('number', 'boolean', 'string', 'enum'),
    currentValue: logicValue, defaultValue: logicValue, implementationStatus: implementedOrPlanned,
    isSituational: flag, isInactive: optional(flag),
    min: optional(finite), max: optional(finite), step: optional(finite), unit: optionalText,
    contextRequirement: optionalText, description: optionalText,
    triggers: list(shape({
      id: text, event: text, action: text, targetNodeId: optionalText, description: optionalText,
      implementationStatus: implementedOrPlanned,
    })),
  })),
});

const npcSpawn = shape({
  id: text, npcKey: text, name: text, role: text,
  spawnType: oneOf('static', 'schedule', 'conditional', 'cinematic', 'event'),
  implementationStatus: implementedOrPlanned, createdAt: text, updatedAt: text,
  conditions: shape({
    timeOfDay: optional(shape({ min: text, max: text })), weather: optional(strings),
    requiredFlags: optional(strings), prerequisites: optional(strings),
    minPlayerLevel: optional(finite), proximityRadiusMeters: optional(finite),
  }),
  preferences: shape({
    preferredLocations: strings, combatStyle: oneOf('defensive', 'aggressive', 'flee', 'bystander'),
    dialogueDisposition: oneOf('friendly', 'hostile', 'neutral', 'guarded'),
    favoriteBeverage: optionalText, sleepSchedule: optionalText, routineNotes: optionalText,
  }),
  behaviorTree: optional(record),
  specialFunctions: list(shape({
    id: text, name: text, trigger: text, effect: text, implementationStatus: implementedOrPlanned, description: optionalText,
  })),
  scenes: list(shape({
    id: text, name: text, type: oneOf('dialogue', 'ambient', 'routine', 'patrol'), participants: strings,
    trigger: text, cameraAngle: optionalText, durationSec: nonnegative, implementationStatus: implementedOrPlanned,
    description: optionalText,
  })),
  specialScenes: list(shape({
    id: text, name: text, cinematicKey: text, triggerCondition: text, cameraPath: text, fov: finite,
    musicCue: optionalText, lightingPreset: optionalText, isInteractive: flag,
    implementationStatus: implementedOrPlanned, description: optionalText,
  })),
});

const draftData = shape({
  timestamp: value => text(value) && Number.isFinite(Date.parse(value)),
  nodes: list(logicNode),
  objects: list(logicObject),
  npcSpawns: list(npcSpawn),
  snapshots: optional(list(shape({
    id: text, graphId: text, versionTag: text, createdAt: text, createdBy: optionalText,
  }))),
});

export function decodeAdminLogicDraft(raw: string): AdminLogicDraftPayload | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!record(value) || !draftData(value)) return null;
    if (value.version === 1 && value.townSimulation === undefined) {
      return { ...value, townSimulation: structuredClone(DEFAULT_TOWN_SIMULATION_STATE) } as unknown as AdminLogicDraftPayload;
    }
    if ((value.version === 1 || value.version === ADMIN_LOGIC_DRAFT_VERSION) && isTownState(value.townSimulation)) {
      return value as unknown as AdminLogicDraftPayload;
    }
  } catch {
    return null;
  }
  return null;
}

export function isSavedLogicNodeList(value: unknown): value is AdminLogicDraftPayload['nodes'] {
  return list(logicNode)(value);
}

export function readCorruptDrafts(storage: Storage, key: string): string[] {
  const raw = storage.getItem(key);
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value) && value.every(text)) return value;
  } catch {
    // Keep an unreadable archive available in its original form.
  }
  return [raw];
}
