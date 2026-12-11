import { tacticalAnchorId, type PairPosition, type TacticalActivityEntry, type TacticalActivity,
  type TacticalEvent, type TacticalOfferRef } from '@rdo-rpg/shared';
import type { Venue } from '../../minigames/types';
import type { BuildingDefinition } from '../buildings/BuildingTypes';
import { toWorld } from '../buildings/RoomTransform';

export interface TacticalOffer extends TacticalOfferRef {
  label: string;
  position: PairPosition;
  catalogAvailable: boolean;
}

export interface PersonalMinigame {
  gameId: string;
  variantId: string;
  venue: Venue;
}

interface OfferOptions {
  buildings: readonly BuildingDefinition[];
  pois: readonly { id: string; category: string; position: PairPosition }[];
  minigame(gameId: string, variantId: string): string | undefined;
  roomMinigame?(id: string, gameId: string, variantId: string): string | undefined;
}

export const outdoorMinigameVariant = (category: string): string | undefined => {
  if (category === 'archery') return 'target-practice';
  if (category === 'quake-valentine') return 'valentine-ffa';
};

export function resolveTacticalOffers({ buildings, pois, minigame, roomMinigame }: OfferOptions): TacticalOffer[] {
  const offers: TacticalOffer[] = [];
  const add = (gameId: string, variantId: string, anchorRef: TacticalOfferRef['anchorRef'], position: PairPosition) => {
    const id = tacticalAnchorId(anchorRef);
    const catalogLabel = minigame(gameId, variantId);
    const label = catalogLabel ?? roomMinigame?.(id, gameId, variantId);
    if (label && [position.x, position.y, position.z].every(Number.isFinite)) {
      offers.push({ id, gameId, variantId, anchorRef, position, label, catalogAvailable: Boolean(catalogLabel) });
    }
  };
  for (const building of buildings) for (const action of building.actions) {
    const floor = building.floors.find(candidate => candidate.id === action.floorId);
    if (floor && action.gameId && action.variantId && action.position && action.interactionPosition && (action.radius ?? 0) > 0) {
      add(action.gameId, action.variantId, { kind: 'action', buildingId: building.id, floorId: floor.id, actionId: action.id },
        toWorld(floor.layout, action.position));
    }
  }
  for (const poi of pois) {
    const variantId = outdoorMinigameVariant(poi.category);
    if (variantId) add(poi.category, variantId, { kind: 'poi', poiId: poi.id }, poi.position);
  }
  return offers;
}

export interface TacticalActivityMarker {
  offer: TacticalOffer;
  status: TacticalActivity['status'];
  personal: boolean;
  events: readonly TacticalEvent[];
}

export function sampleTacticalActivities(offers: readonly TacticalOffer[], entries: readonly TacticalActivityEntry[],
  timeMs: number, local?: PersonalMinigame): TacticalActivityMarker[] {
  const localAnchor = local && (local.venue.buildingId === 'valentine-outdoors'
    ? `poi:${local.venue.actionId}` : `action:${local.venue.buildingId}/${local.venue.floorId}/${local.venue.actionId}`);
  const activities = new Map<string, TacticalActivity>();
  const events = new Map<string, TacticalEvent[]>();
  for (const entry of entries) {
    if (entry.expiresAtMs !== undefined && entry.expiresAtMs <= timeMs) continue;
    if (entry.kind === 'activity') activities.set(entry.id, entry);
    else if (entry.startsAtMs <= timeMs) {
      const id = tacticalAnchorId(entry.anchorRef);
      const current = events.get(id) ?? [];
      current.push(entry);
      events.set(id, current);
    }
  }
  const markers: TacticalActivityMarker[] = [];
  for (const offer of offers) {
    const activity = activities.get(offer.id);
    const status = activity?.gameId === offer.gameId && activity.variantId === offer.variantId ? activity.status : 'unknown';
    if (!offer.catalogAvailable && status === 'unknown') continue;
    const personal = local?.gameId === offer.gameId && local.variantId === offer.variantId && localAnchor === offer.id;
    markers.push({ offer, status, personal, events: events.get(offer.id) ?? [] });
  }
  return markers;
}
