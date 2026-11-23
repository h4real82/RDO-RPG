import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { DEFAULT_TOWN_SIMULATION_STATE, deliveryTransition } from '@rdo-rpg/shared';
import { TownSimulationManager } from './TownSimulationManager';
import { updatePatrolProgress } from './SceneMotion';
import { applyScenePreset } from './SceneAssetAppearance';
import { inspectSceneObject } from '../SceneInspection';

describe('Valentine scene session', () => {
  it('keeps a test simulation independent of the regular game', () => {
    const original = TownSimulationManager.getInstance();
    const isolated = new TownSimulationManager(DEFAULT_TOWN_SIMULATION_STATE, { isolated: true });
    isolated.damageBuilding('hotel', 10);
    expect(isolated.getState().buildings.buildingHealth.hotel).toBe(90);
    expect(original.getState().buildings.buildingHealth.hotel).toBe(100);
  });

  it('reaches arrival through a real driving state only for a configured wagon', () => {
    expect(deliveryTransition('idle', true)).toBe('en_route');
    expect(deliveryTransition('en_route', true)).toBe('unloading');
    expect(deliveryTransition('unloading', true)).toBe('idle');
    expect(deliveryTransition('idle', false)).toBe('unloading');
  });

  it('stops a route at the end unless a configured repeat delay has elapsed', () => {
    const route = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }];
    const progress = { segment: 0, distance: 0, idleSeconds: 0 };
    expect(updatePatrolProgress(route, progress, 3, undefined)).toMatchObject({ x: 1, z: 1, moving: false });
    expect(updatePatrolProgress(route, progress, 30, undefined)).toMatchObject({ x: 1, z: 1, moving: false });
    expect(updatePatrolProgress(route, progress, 0.5, 1)).toMatchObject({ x: 1, z: 0.5, moving: true });
  });

  it('applies a material preset to existing untextured geometry', async () => {
    const model = new Group();
    const original = new MeshStandardMaterial();
    const mesh = new Mesh(new BoxGeometry(), original);
    model.add(mesh);
    await applyScenePreset(model, { color: '#855f32', roughness: 0.8, metalness: 0.1 }, 'test-preset',
      new AbortController().signal);
    expect(mesh.material).not.toBe(original);
    expect(mesh.material.color.getHexString()).toBe('855f32');
    expect(mesh.material).toMatchObject({ name: 'test-preset', roughness: 0.8, metalness: 0.1 });
  });

  it('inspects an authored id and physical material from the selected model', () => {
    const model = new Group();
    model.userData.sceneInspection = { id: 'worker-carpenter', assetUrl: '/runtime/NPC/worker_carpenter.glb' };
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'Wood' }));
    model.add(mesh);
    expect(inspectSceneObject(mesh, 'revision')).toMatchObject({
      id: 'worker-carpenter', revisionId: 'revision', clips: [], rigged: false, materials: ['Wood'],
    });
  });
});
