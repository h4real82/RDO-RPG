import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { applyBarnFindPatina } from './BarnFindPatina';


describe('applyBarnFindPatina', () => {
  it('gives a polished car material a dusty, rougher barn-find finish once', () => {
    const car = new Group();
    const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, metalness: 0.8 });
    car.add(new Mesh(new BoxGeometry(1, 1, 1), material));

    expect(applyBarnFindPatina(car)).toBe(1);
    const once = material.color.clone();
    expect(material.roughness).toBe(0.62);
    expect(material.metalness).toBeLessThanOrEqual(0.35);
    // Warm dust tint: red stays dominant but blue drops most.
    expect(once.b).toBeLessThan(once.r);
    expect(once.r).toBeLessThan(1);

    // Re-applying must not stack additional desaturation.
    expect(applyBarnFindPatina(car)).toBe(0);
    expect(material.color.equals(once)).toBe(true);
  });

  it('never brightens a car that is already rougher than the patina floor', () => {
    const car = new Group();
    const material = new MeshStandardMaterial({ color: '#7a1a1a', roughness: 0.95, metalness: 0 });
    car.add(new Mesh(new BoxGeometry(1, 1, 1), material));
    applyBarnFindPatina(car);
    expect(material.roughness).toBe(0.95);
    expect(material.metalness).toBe(0);
  });
});
