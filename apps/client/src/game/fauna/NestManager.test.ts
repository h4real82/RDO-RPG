import { describe, it, expect, vi } from 'vitest';
import { NestStateEnum } from '@rdo-rpg/shared';
import { NestManager } from './NestManager';

describe('NestManager', () => {
  it('seeds default Valentine nests and supports inspection', () => {
    const manager = new NestManager();
    const churchNest = manager.getNest('church_tower_stork');
    expect(churchNest).toBeDefined();
    expect(churchNest?.species).toBe('stork');
    expect(churchNest?.eggCount).toBe(3);

    const inspectRes = manager.interact('church_tower_stork', 'inspect', false);
    expect(inspectRes.success).toBe(true);
    expect(inspectRes.eggsHarvested).toBe(0);
  });

  it('handles egg plundering and triggers parent bird defense attack if parent is nearby', () => {
    const onParentAttack = vi.fn();
    const manager = new NestManager({ onParentAttack });

    // Plunder pasture buzzard nest with parent nearby
    const plunderRes = manager.interact('pasture_tree_buzzard', 'plunder', true);
    expect(plunderRes.success).toBe(true);
    expect(plunderRes.eggsHarvested).toBe(2);
    expect(plunderRes.parentDefending).toBe(true);
    expect(plunderRes.damageTaken).toBeGreaterThan(0);
    expect(onParentAttack).toHaveBeenCalledWith('pasture_tree_buzzard', 'buzzard', 18);

    // Nest is now empty
    const nest = manager.getNest('pasture_tree_buzzard')!;
    expect(nest.eggCount).toBe(0);
    expect(nest.state).toBe(NestStateEnum.EMPTY);

    // Further plunder fails
    const secondPlunder = manager.interact('pasture_tree_buzzard', 'plunder', false);
    expect(secondPlunder.success).toBe(false);
  });

  it('progresses incubation and hatches chicks at 100%', () => {
    const onEggsHatched = vi.fn();
    const manager = new NestManager({ onEggsHatched });

    const nest = manager.getNest('pasture_tree_buzzard')!;
    nest.hatchProgress = 95;

    manager.updateIncubation(3.0); // 95 + 7.5 >= 100
    expect(nest.state).toBe(NestStateEnum.CHICKS);
    expect(nest.hatchProgress).toBe(100);
    expect(onEggsHatched).toHaveBeenCalledWith('pasture_tree_buzzard', 'buzzard', 2);
  });

  it('triggers predator nest raiding when local rodent density drops below 0.2', () => {
    const onNestRaidedByPredator = vi.fn();
    const manager = new NestManager({ onNestRaidedByPredator });

    // Normal rodent density (1.0) -> No raid
    let raided = manager.evaluatePredatorRaid('station_pond_duck', 1.0);
    expect(raided).toBe(false);

    // Scarce rodent density (0.1) -> Predator raids nest and steals egg
    raided = manager.evaluatePredatorRaid('station_pond_duck', 0.1);
    expect(raided).toBe(true);
    expect(onNestRaidedByPredator).toHaveBeenCalledWith('station_pond_duck', 'stray_cat');

    const nest = manager.getNest('station_pond_duck')!;
    expect(nest.eggCount).toBe(3); // was 4
  });
});
