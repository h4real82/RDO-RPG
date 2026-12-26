import { CircleGeometry, Group, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { TacticalPinBatch } from './TacticalPinBatch';

it('picks the current entity after instances are reordered or removed', () => {
  const parent = new Group();
  const pins = new TacticalPinBatch(parent, new CircleGeometry(1).rotateX(-Math.PI / 2), 6);
  const a = { id: 'a', position: new Vector3(0, 0, 0), scale: 1, color: 0xffffff };
  const b = { id: 'b', position: new Vector3(3, 0, 0), scale: 1, color: 0xff0000 };
  const ray = new Raycaster(new Vector3(3.2, 5, 0), new Vector3(0, -1, 0));

  pins.update([a, b]);
  expect(pins.pick(ray)).toEqual(['b']);
  pins.update([b]);
  expect(pins.pick(ray)).toEqual(['b']);
  pins.update([a]);
  expect(pins.pick(ray)).toEqual([]);
  pins.update([]);
  expect(pins.pick(ray)).toEqual([]);
  pins.dispose();
  expect(parent.children).toHaveLength(0);
});
