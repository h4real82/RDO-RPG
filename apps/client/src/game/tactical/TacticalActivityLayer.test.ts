import { expect, it } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { toWorld } from '../buildings/RoomTransform';
import { resolveTacticalOffers, sampleTacticalActivities } from './TacticalActivityLayer';

const stable = BUILDINGS.byId.get('val-03-stable-ext')!;
const action = stable.actions.find(action => action.id === 'horse-dealer')!;

it('uses the effective room transform and excludes removed actions and unsupported variants', () => {
  const floor = stable.floors[0];
  const layout = { ...floor.layout, x: floor.layout.x + 4, yaw: Math.PI / 2 };
  const effective = { ...stable, floors: [{ ...floor, layout }] };
  const options = { buildings: [effective], pois: [], minigame: (game: string, variant: string) =>
    game === 'horse-race' && variant === 'stable-menu' ? 'Pferderennen' : undefined };
  expect(resolveTacticalOffers(options)).toEqual([expect.objectContaining({
    position: toWorld(layout, action.position!), gameId: 'horse-race', variantId: 'stable-menu',
    anchorRef: { kind: 'action', buildingId: stable.id, floorId: floor.id, actionId: action.id },
  })]);
  expect(resolveTacticalOffers({ ...options, buildings: [{ ...effective, actions: [] }] })).toEqual([]);
  expect(resolveTacticalOffers({ ...options, minigame: () => undefined })).toEqual([]);
});

it('keeps catalog, personal session, room status and finite events distinct', () => {
  const [offer] = resolveTacticalOffers({ buildings: [stable], pois: [], minigame: () => 'Pferderennen' });
  const session = { kind: 'activity' as const, id: offer.id, gameId: offer.gameId, variantId: offer.variantId,
    anchorRef: offer.anchorRef, status: 'inProgress' as const, updatedAtMs: 99 };
  const event = { kind: 'event' as const, id: 'round', eventKind: 'minigame-round' as const, anchorRef: offer.anchorRef,
    startsAtMs: 99, expiresAtMs: 110, visibility: 'room' as const };
  const local = { gameId: offer.gameId, variantId: offer.variantId,
    venue: { buildingId: stable.id, floorId: action.floorId!, actionId: action.id } };
  expect(sampleTacticalActivities([offer], [session, event], 100, local)).toEqual([
    expect.objectContaining({ offer, status: 'inProgress', personal: true, events: [event] }),
  ]);
  expect(sampleTacticalActivities([offer], [event], 110, undefined)[0]).toMatchObject({
    offer, status: 'unknown', personal: false, events: [],
  });
  expect(sampleTacticalActivities([], [session, event], 100, local)).toEqual([]);
});

it('shows a room-backed offer only with authoritative status when local practice is disabled', () => {
  const [offer] = resolveTacticalOffers({ buildings: [stable], pois: [], minigame: () => undefined,
    roomMinigame: (id, game) => game === 'horse-race' ? id : undefined });
  expect(offer.catalogAvailable).toBe(false);
  expect(sampleTacticalActivities([offer], [], 100)).toEqual([]);
  expect(sampleTacticalActivities([offer], [{ ...offer, kind: 'activity', updatedAtMs: 99, status: 'available' }], 100))
    .toMatchObject([{ offer, status: 'available', personal: false }]);
});
