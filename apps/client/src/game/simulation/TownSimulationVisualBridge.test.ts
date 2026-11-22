// @vitest-environment happy-dom
import { Group, Scene } from 'three';
import { expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DEFAULT_TOWN_SIMULATION_STATE } from '@rdo-rpg/shared';
import { TownSimulationManager } from './TownSimulationManager';
import { TownSimulationVisualBridge } from './TownSimulationVisualBridge';

it('places all 14 models on Valentine ground and keeps the idle wagon parked', () => {
  const load = vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation((_url, onLoad) => {
    onLoad({ scene: new Group() } as Parameters<typeof onLoad>[0]);
  });
  const simManager = new TownSimulationManager(DEFAULT_TOWN_SIMULATION_STATE);
  const scene = new Scene();
  const bridge = new TownSimulationVisualBridge({ scene, ground: { heightAt: () => 117 }, simManager });
  try {
    const models: Group[] = [];
    scene.traverse(object => {
      if (object instanceof Group && object.name.startsWith('visual-')) models.push(object);
    });
    expect(models).toHaveLength(14);
    const wagon = scene.getObjectByName('visual-vehicle-delivery-wagon')!;
    const parked = wagon.position.clone();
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
  } finally {
    bridge.dispose();
    load.mockRestore();
  }
});
