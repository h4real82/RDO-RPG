import { Box3, Group, Vector3 } from 'three';

/**
 * Normalizes an imported prop so it stands on the origin with a believable size.
 *
 * Imported runtime models keep their generator's origin, which is often the
 * geometric centre. Placing such a model directly on terrain height buries half
 * of it (hitched horses previously sank ~2.3 m into the ground and were ~5 m
 * tall). This shifts the model onto its lowest point, centres it horizontally
 * and wraps it in a scaled parent so the caller can still position/rotate it.
 */
export function groundAndScaleModel(object: Group, targetHeight: number): Group {
  const bounds = new Box3().setFromObject(object);
  const height = bounds.max.y - bounds.min.y;
  if (!Number.isFinite(height) || height <= 1e-4 || !Number.isFinite(targetHeight) || targetHeight <= 0) {
    return object;
  }
  const center = bounds.getCenter(new Vector3());
  // Parent of a freshly loaded GLB scene is identity, so a local shift is exact.
  object.position.sub(new Vector3(center.x, bounds.min.y, center.z));
  const wrapper = new Group();
  wrapper.add(object);
  wrapper.scale.setScalar(targetHeight / height);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}
