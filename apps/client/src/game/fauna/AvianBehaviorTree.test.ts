import { describe, it, expect, vi } from 'vitest';
import { Group, Raycaster, Scene, Vector3 } from 'three';
import { FaunaState, FaunaType } from '@rdo-rpg/shared';
import { AvianBehaviorTree, type AvianAgentContext } from './AvianBehaviorTree';
import { FaunaManager } from './FaunaManager';

describe('AvianBehaviorTree', () => {
  it('updates soaring flight: advances heading, banking and bobbing', () => {
    const tree = new AvianBehaviorTree();
    const group = new Group();
    const agent: AvianAgentContext = {
      id: 'buzzard_test',
      type: FaunaType.BUZZARD,
      group,
      state: FaunaState.SOARING,
      position: new Vector3(100, 40, 100),
      velocity: new Vector3(0, 0, 0),
      heading: 0,
      pitch: 0,
      roll: 0,
      soarAltitude: 40,
      isDead: false,
      wingFoldAmount: 0
    };

    tree.update(agent, 0.1, 1000);
    expect(agent.heading).toBeGreaterThan(0);
    expect(agent.position.x).not.toBe(100);
    expect(agent.wingFoldAmount).toBeLessThanOrEqual(0.1);
  });

  it('performs dive-bomb: folds wings and transitions to airbrake before impact', () => {
    const tree = new AvianBehaviorTree();
    const group = new Group();
    const agent: AvianAgentContext = {
      id: 'buzzard_dive',
      type: FaunaType.BUZZARD,
      group,
      state: FaunaState.DIVING,
      position: new Vector3(100, 5, 100),
      velocity: new Vector3(0, 0, 0),
      heading: 0,
      pitch: 0,
      roll: 0,
      soarAltitude: 40,
      diveTarget: new Vector3(100, 0, 100),
      isDead: false,
      wingFoldAmount: 0
    };

    // Dive down
    tree.update(agent, 0.1, 1000);
    expect(agent.wingFoldAmount).toBeGreaterThan(0.5);

    // Continue until near ground -> AirBrake triggered
    agent.position.y = 2.0;
    tree.update(agent, 0.05, 1050);
    expect(agent.state).toBe(FaunaState.AIRBRAKE);
  });

  it('handles eagle shot intervention: eagle dies, drops prey', () => {
    const tree = new AvianBehaviorTree();
    const group = new Group();
    const carriedGroup = new Group();
    const agent: AvianAgentContext = {
      id: 'eagle_kidnap',
      type: FaunaType.EAGLE,
      group,
      state: FaunaState.SOARING,
      position: new Vector3(100, 20, 100),
      velocity: new Vector3(0, 2, 0),
      heading: 0,
      pitch: 0,
      roll: 0,
      soarAltitude: 40,
      isDead: false,
      wingFoldAmount: 0,
      carriedGroup,
      carriedId: 'stray_cat'
    };

    const res = tree.triggerEagleHit(agent);
    expect(res.freedPrey).toBe(true);
    expect(agent.isDead).toBe(true);
    expect(agent.state).toBe(FaunaState.DEAD);
    expect(agent.carriedGroup).toBeUndefined();

    // Ragdoll updates downwards
    tree.update(agent, 0.1, 2000);
    expect(agent.velocity.y).toBeLessThan(0);
  });
});

describe('FaunaManager', () => {
  it('spawns default wildlife and nests in Three.js scene', () => {
    const scene = new Scene();
    const manager = new FaunaManager(scene);

    const eagle = manager.getAgent('golden_eagle_01');
    expect(eagle).toBeDefined();
    expect(eagle?.type).toBe(FaunaType.EAGLE);
    expect(eagle?.carriedGroup).toBeDefined();

    const buzzard = manager.getAgent('buzzard_01');
    expect(buzzard).toBeDefined();
    expect(buzzard?.type).toBe(FaunaType.BUZZARD);

    manager.dispose();
  });

  it('detects gunshot raycast hitting golden eagle and invokes pet rescue callback', () => {
    const scene = new Scene();
    const onPetRescued = vi.fn();
    const onEagleShot = vi.fn();

    const manager = new FaunaManager(scene, {
      onPetRescued,
      onEagleShot
    });

    const eagle = manager.getAgent('golden_eagle_01')!;
    const eaglePos = eagle.position;

    // Aim directly at the eagle
    const raycaster = new Raycaster();
    raycaster.set(new Vector3(eaglePos.x, eaglePos.y - 10, eaglePos.z), new Vector3(0, 1, 0));

    const shotResult = manager.checkGunshot(raycaster);
    expect(shotResult.hit).toBe(true);
    expect(shotResult.freedPet).toBe(true);
    expect(onEagleShot).toHaveBeenCalledWith('golden_eagle_01');
    expect(onPetRescued).toHaveBeenCalledWith({
      petId: 'stray_cat_victim',
      species: 'cat',
      loyalty: 100
    });

    manager.dispose();
  });
});
