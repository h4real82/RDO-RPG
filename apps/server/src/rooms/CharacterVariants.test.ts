import assert from 'node:assert/strict';
import test from 'node:test';
import { CharacterVariantRegistry, type CharacterVariant } from '@rdo-rpg/shared';
import { PlayerPairReservations } from './PlayerPairReservations';

const variant = (baseModelId: string, variantId: string, baseUrl: string, kind: CharacterVariant['kind'], hash: string): CharacterVariant => {
  const url = '/runtime/valentine/character-variants/' + baseModelId + '/' + baseModelId + '_' + variantId + '.glb';
  return { baseModelId, variantId, baseUrl, kind, url, thumbnailUrl: url.replace('.glb', '.webp'), sha256: hash.repeat(64) };
};
const cowboy = '/runtime/player-models/characters/cowboy-01/model.glb';
const cowboyTwo = '/runtime/player-models/characters/cowboy-02/model.glb';
const npc = '/runtime/valentine/verified-scene/interiors/npcs/teller.glb';
const catalog = [
  variant('one', 'var_02', cowboy, 'player', 'b'),
  variant('one', 'var_01', cowboy, 'player', 'a'),
  variant('two', 'var_01', cowboyTwo, 'player', 'c'),
  variant('npc', 'var_01', npc, 'npc', 'a'),
  variant('npc', 'var_02', npc, 'npc', 'd'),
];

test('a map reserves simultaneously spawned players and NPCs without duplicate appearance hashes', async () => {
  const room = new CharacterVariantRegistry(catalog);
  const claims = await Promise.all(['player:one', 'player:two', 'player:three', 'player:four']
    .map(id => Promise.resolve().then(() => room.reserve(id, cowboy, 'player'))));
  assert.deepEqual(claims.map(result => result?.baseModelId), ['one', 'one', 'two', undefined]);
  assert.equal(room.reserve('npc:teller', npc, 'npc')?.variantId, 'var_02');
  assert.equal(room.reserve('npc:guest', npc, 'npc'), undefined);
  assert.equal(new Set(room.snapshot().map(item => item.variant.sha256)).size, room.snapshot().length);
  assert.equal(room.reserve('player:one', cowboy, 'player'), claims[0], 'reconnect retains the original claim');
  const secondRoom = new CharacterVariantRegistry(catalog);
  assert.equal(secondRoom.reserve('player:one', cowboy, 'player')?.url, claims[0]?.url);
  room.release('player:one');
  assert.equal(room.reserve('player:four', cowboy, 'player')?.url, claims[0]?.url);
});

test('the paired join protocol returns and commits two distinct appearances for an identical requested avatar', () => {
  const room = new CharacterVariantRegistry(catalog);
  const pairs = new PlayerPairReservations(() => true, room);
  const first = pairs.reserve('first', { characterId: 'cowboy-01', horseId: 'horse-01' });
  const second = pairs.reserve('second', { characterId: 'cowboy-01', horseId: 'horse-02' });
  assert.equal(first.status, 'reserved');
  assert.equal(second.status, 'reserved');
  assert.notEqual(first.status === 'reserved' && first.characterVariantUrl, second.status === 'reserved' && second.characterVariantUrl);
  const result = pairs.commit('first', { player: { x: 0, y: 0, z: 0 }, mount: { x: 3, y: 0, z: 0 }, footprint: { halfWidth: 0.6, halfLength: 1, height: 2 } });
  assert.equal(result.status, 'joined');
  if (result.status === 'joined' && first.status === 'reserved') assert.equal(result.pair.characterVariantUrl, first.characterVariantUrl);
  pairs.release('first');
  assert.equal(room.snapshot().length, 1);
});
