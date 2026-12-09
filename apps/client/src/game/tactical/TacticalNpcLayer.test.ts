import { expect, it } from 'vitest';
import { sampleNpcPatrol, TACTICAL_NPC_PATROLS } from '@rdo-rpg/shared';
import { TacticalNpcLayer } from './TacticalNpcLayer';

const route = TACTICAL_NPC_PATROLS[0];

it('projects identical solo and room patrols and clears stale or unapproved tracks', () => {
  const solo = new TacticalNpcLayer();
  const room = new TacticalNpcLayer();
  const epoch = 5_000;
  const track = sampleNpcPatrol(route, epoch, epoch);
  const source = { routes: [route], tracks: [track], serverTimeMs: epoch + 1_000 };
  solo.advanceLocal(1, () => true);
  expect(room.sampleRoom(source)[0].track.pose).toEqual(solo.sampleSolo()[0].track.pose);
  expect(room.sampleRoom(source)[0].source).toBe('room');
  expect(solo.sampleSolo()[0].source).toBe('solo');
  expect(room.sampleRoom({ ...source, routes: [] })).toEqual([]);
  expect(room.sampleRoom({ ...source, tracks: [] })).toEqual([]);
  expect(room.sampleRoom({ ...source, serverTimeMs: track.expiresAtMs })).toEqual([]);
  expect(room.sampleRoom(undefined)).toEqual([]);
  solo.advanceLocal(1, () => false);
  expect(solo.sampleSolo()).toEqual([]);
});
