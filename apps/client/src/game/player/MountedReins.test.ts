import { expect, it } from 'vitest';
import { Group, Object3D, Vector3 } from 'three';
import { MountedReins } from './MountedReins';

it('snaps both physical rein ends to the mounted hands', () => {
  const root = new Group();
  for (const name of ['left-rein', 'right-rein']) {
    const rein = new Object3D();
    rein.name = name;
    root.add(rein);
  }
  const reins = new MountedReins(root);
  const anchors = { left: new Vector3(-.2, 1.2, .8), right: new Vector3(.2, 1.2, .8) };
  const hands = { left: new Vector3(-.3, 1.4, .1), right: new Vector3(.3, 1.4, .1) };
  reins.update(anchors, hands);
  root.updateMatrixWorld(true);

  for (const [name, end] of [['left-rein', hands.left], ['right-rein', hands.right]] as const) {
    const rein = root.getObjectByName(name)!;
    const worldEnd = new Vector3(0, 0, 1).applyMatrix4(rein.matrixWorld);
    expect(worldEnd.distanceTo(end)).toBeLessThan(1e-6);
  }
  expect(root.visible).toBe(true);
  reins.update(anchors, undefined);
  expect(root.visible).toBe(false);
  reins.dispose();
});
