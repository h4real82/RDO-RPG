import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { WorldState, FaunaType, FaunaState } from '@rdo-rpg/shared';
import { FaunaSimulation } from './FaunaSimulation';

describe('FaunaSimulation', () => {
  let state: WorldState;
  let sim: FaunaSimulation;

  beforeEach(() => {
    state = new WorldState();
    sim = new FaunaSimulation(state, { spawnDefaults: true });
  });

  it('initializes default fauna, nests and entities', () => {
    assert.ok(state.fauna.size >= 4, 'Expected at least 4 fauna entities');
    assert.ok(state.nests.size >= 2, 'Expected at least 2 nests');

    const buzzard = state.fauna.get('fauna_buzzard_01');
    assert.ok(buzzard, 'Buzzard should exist');
    assert.equal(buzzard?.type, FaunaType.BUZZARD);
    assert.equal(buzzard?.state, FaunaState.SOARING);

    const eagle = state.fauna.get('fauna_eagle_01');
    assert.ok(eagle, 'Eagle should exist');
    assert.equal(eagle?.type, FaunaType.EAGLE);
  });

  it('updates soaring entities with circular trajectory and altitude', () => {
    const buzzard = state.fauna.get('fauna_buzzard_01')!;
    const initialHeading = buzzard.heading;
    sim.update(0.05);
    assert.ok(buzzard.heading > initialHeading, 'Heading should advance in turn');
  });

  it('executes eagle shot intervention: eagle dies and rescued pet gets loyalty = 100', () => {
    const eagle = state.fauna.get('fauna_eagle_01')!;
    const cat = state.fauna.get('fauna_cat_stray_01')!;

    // Eagle is carrying the cat in the air
    eagle.carriedEntityId = cat.id;
    eagle.y = 22; // In shootable altitude

    const result = sim.handleEagleShot(eagle.id, 'session_player_1');
    assert.equal(result.success, true);
    assert.equal(eagle.state, FaunaState.DEAD);
    assert.equal(eagle.carriedEntityId, '');

    // Rescued pet assertions
    assert.ok(result.pet, 'Rescued pet should be returned');
    assert.equal(result.pet?.loyalty, 100);
    assert.equal(result.pet?.isRescued, true);
    assert.equal(result.pet?.ownerSessionId, 'session_player_1');
    assert.ok(result.pet?.perks.includes('eagle_survivor'));
  });

  it('registers vendor grudges and triggers assassination pending at high hostility', () => {
    const g1 = sim.registerVendorGrudge('char_123', 'general_store_clerk', false);
    assert.equal(g1.grudgeLevel, 25);
    assert.equal(g1.assassinationPending, false);

    // After robbery escalation
    const g2 = sim.registerVendorGrudge('char_123', 'general_store_clerk', true);
    assert.equal(g2.grudgeLevel, 75);

    // Another incident pushes past 80 threshold
    const g3 = sim.registerVendorGrudge('char_123', 'general_store_clerk', false);
    assert.equal(g3.grudgeLevel, 100);
    assert.equal(g3.assassinationPending, true);
  });
});
