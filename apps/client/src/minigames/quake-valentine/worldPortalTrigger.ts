import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Scene,
  TorusGeometry,
} from 'three';
import { TextureGenerator } from '../../world/TextureGenerator';
import { disposeObjectResources } from '../../game/world/ResourceDisposer';

export interface QuakePortalBeacon {
  readonly group: Group;
  update(deltaSec: number, paused: boolean): void;
  dispose(): void;
}

/**
 * Authored 2.5D -> 3D Sector A/B Quake Arena portal marker in Valentine.
 */
export function createQuakePortalBeacon(
  scene: Scene,
  position: { x: number; y: number; z: number },
  manifestRef: string
): QuakePortalBeacon {
  const pbrWood = TextureGenerator.getAgedWoodTextures();
  const group = new Group();
  group.name = 'valentine-quake-arena-trigger';
  group.userData.placementId = manifestRef;
  group.userData.provenance = 'authored-gameplay';

  const postMat = new MeshStandardMaterial({
    map: pbrWood.diffuse,
    normalMap: pbrWood.normal,
    roughnessMap: pbrWood.roughness,
    roughness: 0.85,
  });
  const post = new Mesh(new BoxGeometry(0.24, 1.55, 0.24), postMat);
  post.position.y = 0.78;

  const plaque = new Mesh(
    new BoxGeometry(0.76, 0.42, 0.14),
    new MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.55, metalness: 0.35 })
  );
  plaque.position.y = 1.46;

  const ring = new Mesh(
    new TorusGeometry(0.46, 0.045, 8, 24),
    new MeshBasicMaterial({ color: '#38bdf8' })
  );
  ring.position.y = 2.08;

  const portalLight = new PointLight('#38bdf8', 2.4, 7, 1.8);
  portalLight.position.y = 2.08;

  group.add(post, plaque, ring, portalLight);
  group.position.set(position.x, position.y, position.z);
  group.traverse((obj) => {
    obj.userData.placementId = manifestRef;
  });
  scene.add(group);

  return {
    group,
    update(deltaSec: number, paused: boolean) {
      if (!paused) {
        ring.rotation.y += deltaSec * 1.8;
      }
    },
    dispose() {
      scene.remove(group);
      disposeObjectResources(group);
    },
  };
}
