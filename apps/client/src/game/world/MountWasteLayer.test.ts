import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { TownSimulationEngine } from '@rdo-rpg/shared';
import { LocalMountWastePort } from '../sessions/MountWastePort';
import { MountWasteLayer } from './MountWasteLayer';

const marker = { id: 'marker', ownerId: 'owner', position: { x: 3, y: 0, z: 0 } };
const stand = { x: 2, y: 0, z: 0 };
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

function setup(reachable = () => true) {
  const assets = new Group();
  const pile = new Group(), shovel = new Group();
  pile.name = 'mount-waste';
  shovel.name = 'street-shovel';
  assets.add(pile, shovel);
  const port = new LocalMountWastePort();
  const town = new TownSimulationEngine();
  const layer = new MountWasteLayer(assets, new Group(), port, count => town.setMountWasteCount(count),
    (_from, target) => reachable() ? { ...target } : undefined, () => ({ x: 0, y: 0, z: 0 }));
  return { layer, town, port };
}

describe('mount waste world', () => {
  it('adds one hygiene penalty and restores it on completed cleaning', async () => {
    const { layer, town, port } = setup();
    await layer.initialize();
    layer.add(marker);
    await flush();
    expect(town.getState().cleanliness.townCleanliness).toBe(97);
    expect(layer.beginCleaning(stand)).toBe(true);
    for (let i = 0; i < 20; i++) layer.update(.1, stand, true, true);
    await flush();
    expect(town.getState().cleanliness.townCleanliness).toBe(100);
    expect((await port.add(marker)).changed).toBe(false);
    layer.dispose();
  });

  it('municipal cleanup waits for a route, reaches the marker and then completes', async () => {
    let reachable = false;
    const { layer } = setup(() => reachable);
    await layer.initialize();
    layer.add(marker);
    await flush();
    for (let i = 0; i < 180; i++) layer.update(.1, stand, true, true);
    expect(layer.size).toBe(1);
    expect(layer.workerPhase).toBe('wait');
    reachable = true;
    const phases = new Set<string>();
    for (let i = 0; i < 60; i++) {
      layer.update(.1, stand, true, true);
      phases.add(layer.workerPhase);
    }
    await flush();
    expect(phases.has('travel')).toBe(true);
    expect(phases.has('cleaning')).toBe(true);
    expect(layer.size).toBe(0);
    layer.dispose();
  });
});
