import { Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';

const DUST = new Color('#b8a894');
const PATINA_FLAG = 'rdo_barnfind_patina';

/**
 * Gives the barn-find a dusty, sun-faded patina so it sits inside the dim shed
 * instead of reading as a freshly polished showroom car. Idempotent: a car mesh
 * may be handed over more than once while the room appearance is rebuilt.
 */
export function applyBarnFindPatina(object: Object3D): number {
  let changed = 0;
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial) || material.userData[PATINA_FLAG]) continue;
      material.color.lerp(DUST, 0.16);
      material.roughness = Math.min(1, Math.max(material.roughness, 0.62));
      material.metalness = Math.min(material.metalness, 0.35);
      material.userData[PATINA_FLAG] = true;
      material.needsUpdate = true;
      changed += 1;
    }
  });
  return changed;
}
