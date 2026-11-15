import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  WorldState,
  SpecialEntitySchema,
  SpecialEntityType,
  FecesActionType,
  FaunaEntity,
  FaunaType
} from '@rdo-rpg/shared';
import { ChaosSimulation } from './ChaosSimulation.js';

describe('ChaosSimulation V5.0', () => {
  let state: WorldState;
  let sim: ChaosSimulation;

  beforeEach(() => {
    state = new WorldState();
    sim = new ChaosSimulation(state, { spawnDefaults: true });
  });

  it('initializes default socio-economic and municipal run state', () => {
    assert.ok(state.serverRun, 'serverRun schema should exist');
    assert.equal(state.serverRun.copKillCountStation, 0);
    assert.equal(state.serverRun.cocainePriceModifier, 1.0);
    assert.equal(state.serverRun.cityHygieneLevel, 100.0);
    assert.equal(state.serverRun.activeCatCountInSaloon, 0);
    assert.equal(state.serverRun.chaosIndex, 0);
  });

  it('records cop kills at station, deflates cocaine price, and triggers Gizmo when filthy', () => {
    // 1 cop kill: discount = 0.08, price modifier = 0.92
    const res1 = sim.recordCopKillStation();
    assert.equal(res1.newModifier, 0.92);
    assert.equal(res1.currentPrice, 46.0);
    assert.equal(res1.gizmoTriggered, false);

    // Simulate 8 cop kills -> modifier drops to 0.36 (<= 0.40)
    for (let i = 0; i < 7; i++) {
      sim.recordCopKillStation();
    }
    const currentPriceInfo = sim.getCocainePrice();
    assert.ok(currentPriceInfo.modifier <= 0.40, 'Modifier should drop below 0.40');

    // Make town filthy (< 40 hygiene)
    state.serverRun.cityHygieneLevel = 35.0;

    // Next cop kill triggers Gizmo spawn
    const resTrigger = sim.recordCopKillStation();
    assert.equal(resTrigger.gizmoTriggered, true);

    const gizmo = Array.from(state.specialEntities.values()).find(
      (e) => e.entityType === SpecialEntityType.GIZMO
    );
    assert.ok(gizmo, 'Gizmo should have spawned in world');
    assert.equal(gizmo?.state, 'begging_alcohol');
  });

  it('processes municipal cleaner bribery, reducing hygiene and increasing chaos', () => {
    // Attempt insufficient bribe
    const failRes = sim.bribeCleaningStaff('cleaner_01', 5);
    assert.equal(failRes.success, false);

    // Valid bribe >= $15
    const successRes = sim.bribeCleaningStaff('cleaner_01', 20);
    assert.equal(successRes.success, true);
    assert.equal(state.serverRun.cityHygieneLevel, 85.0);
    assert.equal(state.serverRun.chaosIndex, 10);
  });

  it('accumulates cats in saloon and triggers Gordon Shumway (ALF) after 300 seconds', () => {
    // Place 16 cats in Smithfield's Saloon (x: 300, z: 350)
    for (let i = 0; i < 16; i++) {
      const cat = new FaunaEntity();
      cat.id = `cat_saloon_${i}`;
      cat.type = FaunaType.CAT;
      cat.x = 300;
      cat.y = 0;
      cat.z = 350;
      state.fauna.set(cat.id, cat);
    }

    // Tick for 50 seconds: timer increments but ALF not yet triggered
    sim.update(50);
    assert.equal(state.serverRun.activeCatCountInSaloon, 16);
    let alf = Array.from(state.specialEntities.values()).find((e) => e.entityType === SpecialEntityType.ALF);
    assert.equal(alf, undefined, 'ALF should not spawn before 300 seconds');

    // Advance remaining 255 seconds (total > 300)
    sim.update(255);
    alf = Array.from(state.specialEntities.values()).find((e) => e.entityType === SpecialEntityType.ALF);
    assert.ok(alf, 'ALF should spawn after 300 seconds of cat overcrowding');
    assert.equal(alf?.state, 'saloon_breach');
  });

  it('transforms Gizmo at horse water trough with detonation shockwave and 125% Gremlin', () => {
    const gizmo = sim.spawnGizmo();
    assert.ok(gizmo, 'Gizmo should exist before transform');

    const troughCoords = { x: 310, y: 0, z: 435 };
    const detonation = sim.triggerWaterTroughTransformation(gizmo.id, 'session_cowboy_1', troughCoords);

    assert.equal(detonation.success, true);
    assert.equal(detonation.shockwaveRadius, 10.0);
    assert.equal(detonation.stunDurationSeconds, 4.0);
    assert.equal(detonation.knockbackImpulse, 12.0);

    // Gizmo deleted, Gremlin spawned
    const oldGizmo = state.specialEntities.get(gizmo.id);
    assert.equal(oldGizmo, undefined);

    const gremlin = state.specialEntities.get(detonation.gremlinEntityId!);
    assert.ok(gremlin, 'Gremlin should be active');
    assert.equal(gremlin?.entityType, SpecialEntityType.GREMLIN);
    assert.equal(gremlin?.aggressionLevel, 125);
    assert.equal(gremlin?.heldItemId, 'dynamite');
  });

  it('handles feces warfare actions: pickup, throw, and face-dunking', () => {
    const pickupRes = sim.handleFecesAction('session_cowboy_1', FecesActionType.PICKUP);
    assert.equal(pickupRes.success, true);
    assert.equal(pickupRes.debuffApplied, 'feces_equipped');

    const throwRes = sim.handleFecesAction('session_cowboy_1', FecesActionType.THROW, 'session_target_2');
    assert.equal(throwRes.success, true);
    assert.equal(throwRes.debuffApplied, 'blinding_brown_vignette');

    const dunkRes = sim.handleFecesAction('session_cowboy_1', FecesActionType.DUNK_FACE, 'npc_barkeep');
    assert.equal(dunkRes.success, true);
    assert.equal(dunkRes.debuffApplied, 'disgust_slow_20_percent');
  });

  it('dispatches GSG9 tactical squad via smartphone call and reinforces casualties', () => {
    // Cannot dispatch without active Gremlin
    const noGremlinCall = sim.requestGSG9Intervention('invalid_gremlin');
    assert.equal(noGremlinCall.success, false);

    // Spawn Gremlin
    const gremlin = new SpecialEntitySchema();
    gremlin.id = 'active_gremlin_1';
    gremlin.entityType = SpecialEntityType.GREMLIN;
    state.specialEntities.set(gremlin.id, gremlin);

    // Valid dispatch
    const callRes = sim.requestGSG9Intervention(gremlin.id);
    assert.equal(callRes.success, true);
    assert.equal(callRes.squadSpawned, true);

    const ops = Array.from(state.specialEntities.values()).filter(
      (e) => e.entityType === SpecialEntityType.GSG9_OPERATIVE
    );
    assert.equal(ops.length, 3, 'Should spawn 3 tactical operatives');

    // Simulate 1 operative killed in action
    state.specialEntities.delete(ops[0].id);
    assert.equal(
      Array.from(state.specialEntities.values()).filter((e) => e.entityType === SpecialEntityType.GSG9_OPERATIVE).length,
      2
    );

    // Advance 11 seconds of simulation tick -> reinforcements arrive from town edge
    sim.update(11.0);
    const reinforcedOps = Array.from(state.specialEntities.values()).filter(
      (e) => e.entityType === SpecialEntityType.GSG9_OPERATIVE
    );
    assert.equal(reinforcedOps.length, 3, 'GSG9 squad should be reinforced back to 3 operators');
  });

  it('breaks walls and learns firearms as the Gremlin rampages', () => {
    const gremlin = new SpecialEntitySchema();
    gremlin.id = 'wall_gremlin';
    gremlin.entityType = SpecialEntityType.GREMLIN;
    gremlin.state = 'rampage';
    gremlin.aggressionLevel = 125;
    state.specialEntities.set(gremlin.id, gremlin);

    const breakRes = sim.handleGremlinWallBreak(gremlin.id, 'saloon_west_wall');
    assert.equal(breakRes.success, true);
    assert.equal(breakRes.shatteredWallId, 'saloon_west_wall');
    assert.equal(gremlin.aggressionLevel, 135);
    assert.equal(sim.handleGremlinWallBreak('missing', 'x').success, false);

    const lootRes = sim.handleGremlinFirearmLoot(gremlin.id, 'revolver_schofield');
    assert.equal(lootRes.success, true);
    assert.equal(lootRes.learnedFirearms, true);
    assert.equal(gremlin.heldItemId, 'revolver_schofield');
    assert.equal(gremlin.state, 'armed_rampage');
    assert.equal(sim.handleGremlinFirearmLoot(gremlin.id, '').success, false);
  });

  it('applies server-side dynamite and animal splatter to fauna', () => {
    const cow = new FaunaEntity();
    cow.id = 'fauna_cow_splatter';
    cow.type = FaunaType.CAT;
    cow.x = 10;
    cow.z = 10;
    state.fauna.set(cow.id, cow);

    const boom = sim.handleSplatter('dynamite', cow.id);
    assert.equal(boom.success, true);
    assert.equal(boom.gibCount, 12);
    assert.equal(boom.radius, 6);
    assert.equal(boom.bloodPool, true);
    assert.equal(state.fauna.get(cow.id), undefined);

    const rat = new FaunaEntity();
    rat.id = 'fauna_rat_splatter';
    rat.type = FaunaType.RAT;
    state.fauna.set(rat.id, rat);
    const bite = sim.handleSplatter('animal', rat.id);
    assert.equal(bite.success, true);
    assert.equal(bite.gibCount, 5);
    assert.equal(sim.handleSplatter('dynamite', 'missing_entity').success, false);
  });
});
