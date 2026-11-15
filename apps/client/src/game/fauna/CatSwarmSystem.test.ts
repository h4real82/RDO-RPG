import { describe, it, expect, vi } from 'vitest';
import { Vector3 } from 'three';
import { CatSwarmSystem } from './CatSwarmSystem';

describe('CatSwarmSystem', () => {
  it('initializes a flock of 15-20 cats around player', () => {
    const system = new CatSwarmSystem(18);
    expect(system.catCount).toBe(18);
    expect(system.isFatalityReady).toBe(true);
    expect(system.remainingFatalityCooldown).toBe(0);
  });

  it('triggers fatality attack: all cats pounce, deal continuous DPS, and enter cooldown', () => {
    const onFatalityStart = vi.fn();
    const onFatalityTick = vi.fn();
    const onFatalityEnd = vi.fn();

    const system = new CatSwarmSystem(16, {
      onFatalityStart,
      onFatalityTick,
      onFatalityEnd
    });

    const targetPos = new Vector3(20, 0, 20);
    const triggered = system.triggerFatalityAttack('bandit_boss', targetPos);
    expect(triggered).toBe(true);
    expect(system.isFatalityReady).toBe(false);
    expect(system.remainingFatalityCooldown).toBe(120);
    expect(onFatalityStart).toHaveBeenCalledWith('bandit_boss');

    // Run ticks during fatality duration
    system.update(new Vector3(0, 0, 0), 1.0);
    expect(onFatalityTick).toHaveBeenCalled();

    // Advance 6 seconds to complete fatality
    system.update(new Vector3(0, 0, 0), 5.5);
    expect(onFatalityEnd).toHaveBeenCalledWith('bandit_boss');
  });

  it('handles companion cat snuggling female NPC and triggers social engineering dialogue', () => {
    const onSocialEncounter = vi.fn();
    const system = new CatSwarmSystem(15, { onSocialEncounter });

    const npcPos = new Vector3(10, 0, 10);
    const started = system.triggerNpcSnuggle('saloon_lady_mary', 'Mary-Beth', npcPos);
    expect(started).toBe(true);

    const leader = system.getCat(0)!;
    expect(leader.state).toBe('snuggling');

    // Update 3 seconds -> triggers social encounter
    system.update(new Vector3(0, 0, 0), 3.0);
    expect(onSocialEncounter).toHaveBeenCalledWith(
      expect.objectContaining({
        npcId: 'saloon_lady_mary',
        npcName: 'Mary-Beth',
        rewardCode: 'saloon_safe_code_4421'
      })
    );
    expect(leader.state).toBe('flocking');
  });
});
