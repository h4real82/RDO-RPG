import { describe, it, expect } from 'vitest';
import {
  TownSimulationEngine,
  DEFAULT_TOWN_SIMULATION_STATE,
  RESPAWN_INTERVAL_LADDER_MINUTES
} from '@rdo-rpg/shared';

describe('TownSimulationEngine (SSOT New Game Initialization)', () => {
  it('1. Deterministic New Game State: exact required initial values', () => {
    const engine = new TownSimulationEngine();
    const state = engine.getState();

    // 1. Polizei-Schutz: 100%
    expect(state.police.protectionLevel).toBe(100);
    expect(state.police.officers).toHaveLength(4);
    for (const officer of state.police.officers) {
      expect(officer.status).toBe('active');
      expect(officer.deathCount).toBe(0);
      expect(officer.currentLadderIndex).toBe(0);
      expect(officer.peaceRadiusMeters).toBeGreaterThanOrEqual(35);
    }
    expect(state.police.respawnLadderMinutes).toEqual([1, 2, 4, 8, 16, 32, 64]);

    // 2. Chaos-Level: 0%
    expect(state.chaos.chaosLevel).toBe(0);
    expect(state.chaos.penalties.policePenalty).toBe(0);
    expect(state.chaos.penalties.drunkNpcPenalty).toBe(0);
    expect(state.chaos.penalties.aggressiveNpcPenalty).toBe(0);
    expect(state.chaos.penalties.specialFiguresPenalty).toBe(0);
    expect(state.chaos.activeSpecialFigures).toHaveLength(0);

    // 3. Gebäude-Health: 100% pro Gebäude
    const buildings = Object.keys(state.buildings.buildingHealth);
    expect(buildings.length).toBeGreaterThanOrEqual(37);
    for (const bId of buildings) {
      expect(state.buildings.buildingHealth[bId]).toBe(100);
    }
    expect(state.buildings.repairQueue).toHaveLength(0);
    expect(state.buildings.repairTeam.workers).toHaveLength(3);
    expect(state.buildings.repairTeam.status).toBe('idle');

    // 4. Handel: 100%
    expect(state.trade.tradeIndex).toBe(100);
    expect(state.trade.prices.regularGoodsMultiplier).toBe(1.0);
    expect(state.trade.prices.contrabandMultiplier).toBe(2.5);
    expect(state.trade.deliveryWagon.nextDeliverySeconds).toBe(180);
    expect(state.trade.trainDelivery.nextTrainSeconds).toBe(600);
    expect(state.trade.trainDelivery.unloadingDurationSeconds).toBe(45);

    // 5. Sozialverhalten: 100%
    expect(state.social.socialHarmony).toBe(100);
    expect(state.social.venueVisitors.smithfieldsSaloon).toBe(3);
    expect(state.social.venueVisitors.keanesSaloon).toBe(2);
    expect(state.social.venueVisitors.cinemaTent).toBe(3);
    expect(state.social.drunkCount).toBe(0);
    expect(state.social.aggressiveCount).toBe(0);

    // 6. Sauberkeit: 100%
    expect(state.cleanliness.townCleanliness).toBe(100);
    expect(state.cleanliness.corpseCount).toBe(0);
    expect(state.cleanliness.dirtyDishesCount).toBe(0);
    expect(state.cleanliness.verminCount).toBe(0);
    expect(state.cleanliness.corpseQueue).toHaveLength(0);
    expect(state.cleanliness.undertaker.status).toBe('idle');
  });

  describe('2. Police Protection, Exponential Respawn & 10m De-escalation', () => {
    it('reduces protection by 25% per officer death and starts exponential respawn countdown', () => {
      const engine = new TownSimulationEngine();

      // Kill officer 1
      const killed = engine.killOfficer('officer-malloy-sr');
      expect(killed).toBe(true);

      const state1 = engine.getState();
      expect(state1.police.protectionLevel).toBe(75);
      const officer1 = state1.police.officers.find(o => o.id === 'officer-malloy-sr')!;
      expect(officer1.status).toBe('dead');
      expect(officer1.deathCount).toBe(1);
      expect(officer1.respawnRemainingSec).toBe(1 * 60); // 1 minute
      expect(officer1.currentLadderIndex).toBe(1); // Escalated to next step

      // Tick 30 seconds -> still dead, 30s remaining
      engine.tick(30);
      expect(officer1.status).toBe('dead');
      expect(officer1.respawnRemainingSec).toBe(30);

      // Tick 31 seconds -> respawns!
      engine.tick(31);
      expect(officer1.status).toBe('active');
      expect(officer1.respawnRemainingSec).toBe(0);
      expect(engine.getState().police.protectionLevel).toBe(100);

      // Kill officer 1 again -> 2nd death uses ladder index 1 = 2 minutes (120s)
      engine.killOfficer('officer-malloy-sr');
      expect(officer1.deathCount).toBe(2);
      expect(officer1.respawnRemainingSec).toBe(2 * 60);
      expect(officer1.currentLadderIndex).toBe(2); // Next is 4 min
    });

    it('de-escalates ladder index after 10 minutes (600s) of active service without incident', () => {
      const engine = new TownSimulationEngine();
      const officer = engine.getState().police.officers[0];
      officer.currentLadderIndex = 3; // 8 minutes step

      // Tick 599 seconds
      engine.tick(599);
      expect(officer.currentLadderIndex).toBe(3);

      // Tick 2 seconds (crosses 600s)
      engine.tick(2);
      expect(officer.currentLadderIndex).toBe(2); // De-escalated by 1 step!
    });
  });

  describe('3. Dynamic Chaos Calculation & Gremlin Spike', () => {
    it('increases chaos when police drops, drunks appear, and gremlin is active', () => {
      const engine = new TownSimulationEngine();

      // At 100% police: chaos = 0
      expect(engine.getState().chaos.chaosLevel).toBe(0);

      // Kill 2 officers -> protection 50% -> police penalty = (100 - 50)*0.4 = 20
      engine.killOfficer('officer-malloy-sr');
      engine.killOfficer('officer-miller');
      expect(engine.getState().chaos.chaosLevel).toBeGreaterThanOrEqual(20);

      // Add drunks
      engine.spawnDrunkNpc();
      engine.spawnDrunkNpc();
      expect(engine.getState().chaos.penalties.drunkNpcPenalty).toBe(10);

      // Activate Gremlin
      engine.toggleSpecialFigure('gremlin', true);
      expect(engine.getState().chaos.penalties.specialFiguresPenalty).toBe(25);
      expect(engine.getState().chaos.chaosLevel).toBeGreaterThanOrEqual(55);
    });
  });

  describe('4. Building Health & Sequential 3-Worker Repair Queue', () => {
    it('automatically queues repair order when health <= 80% and processes sequentially', () => {
      const engine = new TownSimulationEngine();

      // Damage Saloon to 85% -> not queued yet
      engine.damageBuilding('smithfields-saloon', 15);
      expect(engine.getState().buildings.buildingHealth['smithfields-saloon']).toBe(85);
      expect(engine.getState().buildings.repairQueue).toHaveLength(0);

      // Damage Saloon further to 75% -> queued!
      engine.damageBuilding('smithfields-saloon', 10);
      expect(engine.getState().buildings.buildingHealth['smithfields-saloon']).toBe(75);
      expect(engine.getState().buildings.repairQueue).toHaveLength(1);

      // Also damage General Store to 70% -> queued as second ticket
      engine.damageBuilding('general-store', 30);
      expect(engine.getState().buildings.repairQueue).toHaveLength(2);

      // First tick starts repair on Saloon (first ticket, damage = 25% -> required = 37.5s)
      engine.tick(1);
      const team = engine.getState().buildings.repairTeam;
      expect(team.status).toBe('repairing');
      expect(team.activeTicketId).toContain('smithfields-saloon');

      // Tick 40 seconds -> Saloon repair completes (restored to 100%), team moves to General Store
      engine.tick(40);
      expect(engine.getState().buildings.buildingHealth['smithfields-saloon']).toBe(100);
      expect(team.activeTicketId).toContain('general-store');

      // Finish General store repair
      engine.tick(50);
      expect(engine.getState().buildings.buildingHealth['general-store']).toBe(100);
      expect(team.status).toBe('idle');
      expect(engine.getState().buildings.repairQueue).toHaveLength(0);
    });
  });

  describe('5. Cleanliness, Dishes, Corpses & Vermin', () => {
    it('replays queued repairs and sequential cleanup using only simulation time', () => {
      const replay = () => {
        const engine = new TownSimulationEngine();
        engine.damageBuilding('general-store', 25);
        const first = engine.registerCorpse({ x: 1, y: 0, z: 2 });
        const second = engine.registerCorpse({ x: 3, y: 0, z: 4 });
        expect(first).not.toBe(second);
        engine.tick(11);
        expect(engine.getState().cleanliness.corpseCount).toBe(2);
        engine.tick(1);
        expect(engine.getState().cleanliness.corpseCount).toBe(1);
        const resumed = new TownSimulationEngine(engine.getState());
        resumed.tick(12);
        expect(resumed.getState().cleanliness.corpseCount).toBe(0);
        return resumed.getState();
      };

      expect(replay()).toEqual(replay());
    });

    it('lowers cleanliness with dirty dishes and corpses, spawning vermin below 60%', () => {
      const engine = new TownSimulationEngine();
      expect(engine.getState().cleanliness.townCleanliness).toBe(100);

      // Add dirty dishes
      engine.addDirtyDishes(20);
      expect(engine.getState().cleanliness.townCleanliness).toBeLessThan(100);

      // Register corpse (each corpse = -15%)
      engine.registerCorpse({ x: -20, y: 0, z: 15 });
      engine.registerCorpse({ x: -22, y: 0, z: 14 });
      expect(engine.getState().cleanliness.corpseCount).toBe(2);

      const cleanliness = engine.getState().cleanliness.townCleanliness;
      expect(cleanliness).toBeLessThan(60);
      // Vermin spawned!
      expect(engine.getState().cleanliness.verminCount).toBeGreaterThan(0);

      // Undertaker processes corpse queue
      engine.tick(1);
      expect(engine.getState().cleanliness.undertaker.status).toBe('hauling');
    });
  });

  describe('6. Trade Logistics & Police-Coupled Pricing', () => {
    it('inverts regular vs contraband prices when police protection collapses', () => {
      const engine = new TownSimulationEngine();

      // High protection: regular 1.0x, contraband 2.5x
      expect(engine.getState().trade.prices.regularGoodsMultiplier).toBe(1.0);
      expect(engine.getState().trade.prices.contrabandMultiplier).toBe(2.5);

      // Kill all 4 officers -> protection = 0%
      for (const officer of engine.getState().police.officers) {
        engine.killOfficer(officer.id);
      }
      expect(engine.getState().police.protectionLevel).toBe(0);

      const prices = engine.getState().trade.prices;
      // Regular goods become scarce and expensive (>= 2.0x)
      expect(prices.regularGoodsMultiplier).toBeGreaterThanOrEqual(2.0);
      // Contraband floods town and becomes cheap (<= 0.85x)
      expect(prices.contrabandMultiplier).toBeLessThanOrEqual(0.85);
    });
  });

  describe('7. Social Harmony, Aggression Flip & Shootouts', () => {
    it('flips drunks to aggression when harmony drops below 40%, and shootout resolves casualties', () => {
      const engine = new TownSimulationEngine();

      // Spawn drunks
      for (let i = 0; i < 6; i++) {
        engine.spawnDrunkNpc();
      }
      // Kill 3 officers to spike chaos
      engine.killOfficer('officer-malloy-sr');
      engine.killOfficer('officer-miller');
      engine.killOfficer('officer-cooper');

      engine.tick(5);
      const social = engine.getState().social;
      expect(social.socialHarmony).toBeLessThan(40);
      // Drunks flipped into aggressive NPCs
      expect(social.aggressiveCount).toBeGreaterThan(0);

      // Simulate shootout
      const result = engine.simulateShootout();
      expect(['police', 'outlaw']).toContain(result.winner);
      expect(result.message.length).toBeGreaterThan(10);
    });
  });
});
