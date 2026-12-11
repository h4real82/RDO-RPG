import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerPairReservations } from './PlayerPairReservations';

const choice = { characterId: 'cowboy-01', horseId: 'horse-01' };
const disjointChoice = { characterId: 'cowboy-02', horseId: 'horse-02' };
const spawn = {
  player: { x: 10, y: 2, z: 20 },
  mount: { x: 12, y: 2, z: 20 },
  footprint: { halfWidth: .5, halfLength: 1, height: 2 },
};

test('synchronous reservation admits one of two simultaneous identical selections', async () => {
  const pairs = new PlayerPairReservations();
  const [first, second] = await Promise.all(['first', 'second'].map(id => Promise.resolve().then(() => pairs.reserve(id, choice))));
  assert.equal(first.status, 'reserved');
  const occupiedModels = [{ ...choice, characterColor: 'original' }];
  assert.deepEqual(second, { status: 'conflict', characterTaken: true, mountTaken: true, occupiedModels });
  assert.deepEqual(pairs.reserve('second', { ...choice, horseId: 'horse-02' }), {
    status: 'conflict', characterTaken: true, mountTaken: false, occupiedModels,
  });
  assert.equal(pairs.reserve('third', disjointChoice).status, 'reserved');
});

test('aborting frees both model choices and a pending reservation never appears in the world', () => {
  const pairs = new PlayerPairReservations();
  assert.equal(pairs.reserve('first', choice).status, 'reserved');
  assert.deepEqual(pairs.active(), []);
  pairs.release('first');
  assert.equal(pairs.reserve('second', choice).status, 'reserved');
});

test('distinct clothing colors reserve the same base character with different mounts', () => {
  const pairs = new PlayerPairReservations();
  assert.equal(pairs.reserve('first', choice).status, 'reserved');
  const variant = { ...choice, horseId: 'horse-02', characterColor: 'petrol' };
  assert.equal(pairs.reserve('second', variant).status, 'reserved');
  assert.deepEqual(pairs.reserve('third', { ...variant, horseId: 'horse-03' }), {
    status: 'conflict', characterTaken: true, mountTaken: false, occupiedModels: [{ ...choice, characterColor: 'original' }, variant],
  });
  assert.deepEqual(pairs.reserve('third', { ...variant, characterColor: 'invalid' }), { status: 'invalid' });
});

test('a duplicate commit and reconnect return the same pair and overlapping places are rejected', () => {
  const pairs = new PlayerPairReservations();
  pairs.reserve('first', choice);
  pairs.reserve('second', disjointChoice);
  const first = pairs.commit('first', spawn);
  assert.equal(first.status, 'joined');
  assert.deepEqual(pairs.reserve('first', disjointChoice), first);
  assert.deepEqual(pairs.commit('first', spawn), first);
  assert.deepEqual(pairs.commit('second', spawn), { status: 'spawn_conflict' });
  assert.equal(pairs.active().length, 1);
});
