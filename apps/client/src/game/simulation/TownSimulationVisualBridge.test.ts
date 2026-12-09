// @vitest-environment happy-dom
import { Group, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DEFAULT_TOWN_SIMULATION_STATE, TACTICAL_NPC_PATROLS } from '@rdo-rpg/shared';
import { TacticalNpcLayer } from '../tactical/TacticalNpcLayer';
import { TownSimulationManager } from './TownSimulationManager';
import { TownSimulationVisualBridge } from './TownSimulationVisualBridge';

it('grounds town models, repeats clear patrols and stops before blocked terrain', () => {
  const load = vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation((_url, onLoad) => {
    onLoad({ scene: new Group() } as Parameters<typeof onLoad>[0]);
  });
  const simManager = new TownSimulationManager(DEFAULT_TOWN_SIMULATION_STATE);
  const scene = new Scene();
  let blocked = true;
  const bridge = new TownSimulationVisualBridge({
    scene, ground: { heightAt: () => 117 }, simManager,
    canMove: () => !blocked,
  });
  try {
    const models: Group[] = [];
    scene.traverse(object => {
      if (object instanceof Group && object.name.startsWith('visual-')) models.push(object);
    });
    expect(models).toHaveLength(14);
    const wagon = scene.getObjectByName('visual-vehicle-delivery-wagon')!;
    const parked = wagon.position.clone();
    const officer = scene.getObjectByName('visual-officer-malloy-sr')!;
    const worker = scene.getObjectByName('visual-worker-carpenter')!;
    const patrolStart = officer.position.clone();
    const workerStart = worker.position.clone();
    expect(bridge.nearbyTownActor(new Vector3(patrolStart.x, 120, patrolStart.z), () => true)).toBeUndefined();
    expect(bridge.nearbyTownActor(patrolStart, () => false)).toBeUndefined();
    expect(bridge.nearbyTownActor(patrolStart, () => true)?.actor).toBe(officer);
    for (let tick = 0; tick < 2; tick++) {
      expect(simManager.getState().trade.deliveryWagon.status).toBe('idle');
      expect(wagon.visible).toBe(true);
      expect(wagon.position).toEqual(parked);
      for (const model of models) {
        expect(model.position.x).toBeGreaterThan(-350);
        expect(model.position.x).toBeLessThan(-160);
        expect(model.position.z).toBeGreaterThanOrEqual(-1040);
        expect(model.position.z).toBeLessThanOrEqual(-502);
        expect(model.position.y).toBe(117);
      }
      simManager.update(30);
      bridge.update(0.1);
    }
    expect(officer.position).toEqual(patrolStart);
    expect(bridge.nearbyTownActor(workerStart, () => true)?.actor).toBe(worker);
    blocked = false;
    for (let tick = 0; tick < 30; tick++) bridge.update(.1);
    expect(worker.position.distanceTo(workerStart)).toBeGreaterThan(1);
    for (let tick = 0; tick < 50; tick++) bridge.update(.1);
    expect(officer.position.distanceTo(patrolStart)).toBeGreaterThan(7);
    for (let tick = 0; tick < 100; tick++) bridge.update(.1);
    expect(officer.position.distanceTo(patrolStart)).toBeLessThan(7);
  } finally {
    bridge.dispose();
    load.mockRestore();
  }
});

it('draws the grounded officer and emits its map marker from the same sample', () => {
  const load = vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation((_url, onLoad) => {
    onLoad({ scene: new Group() } as Parameters<typeof onLoad>[0]);
  });
  const scene = new Scene();
  const source = new TacticalNpcLayer();
  const simManager = new TownSimulationManager(DEFAULT_TOWN_SIMULATION_STATE);
  const bridge = new TownSimulationVisualBridge({ scene, ground: { heightAt: () => 117 }, simManager, tacticalPatrols: true });
  try {
    const { npcId } = TACTICAL_NPC_PATROLS[0];
    const officer = scene.getObjectByName('visual-' + npcId)!;
    const frame = () => {
      source.advanceLocal(.5, id => bridge.isLocalPatrolActive(id));
      bridge.update(.5, source.sampleSolo());
    };
    frame();
    const marker = bridge.readTacticalNpcs().find(entry => entry.track.npcId === npcId)!;
    expect(marker.source).toBe('solo');
    expect(marker.track.action).toBe('patrol');
    expect(officer.visible).toBe(true);
    expect(officer.position.toArray()).toEqual([marker.track.pose.x, marker.y, marker.track.pose.z]);
    expect(officer.rotation.y).toBe(marker.track.pose.heading);
    simManager.killOfficer(npcId);
    frame();
    expect(officer.visible).toBe(false);
    expect(bridge.readTacticalNpcs().some(entry => entry.track.npcId === npcId)).toBe(false);
  } finally {
    bridge.dispose();
    load.mockRestore();
  }
});
