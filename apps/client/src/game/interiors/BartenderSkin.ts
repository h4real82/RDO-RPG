import { Float32BufferAttribute, MathUtils, SkinnedMesh, type Group } from 'three';

export const BARTENDER_ASSET = 'interiors/npcs/smart-mesh-bartender.glb';
const FOLLOW_THROUGH = 'bartender-upper-body-follow-through';
const SHERIFF_FOLLOW_THROUGH = 'sheriff-upper-body-follow-through';

export const SHERIFF_ASSET = 'interiors/npcs/smart-mesh-sheriff.glb';

export function prepareSheriffSkin(actor: Group): void {
  actor.traverse(object => {
    if (!(object instanceof SkinnedMesh) || object.geometry.morphAttributes.position?.length) return;
    const geometry = object.geometry;
    const position = geometry.getAttribute('position');
    const offsets = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      // This export uses a unit-height bind mesh. Keep the deformation inside the front of the uniform.
      const chest = MathUtils.smoothstep(position.getZ(i), .034, .084)
        * (1 - MathUtils.smoothstep(Math.abs(position.getY(i) - .733), .022, .055))
        * (1 - MathUtils.smoothstep(Math.abs(position.getX(i)), .065, .105));
      offsets[i * 3 + 1] = chest * .01;
      offsets[i * 3 + 2] = chest * .004;
    }
    const morph = new Float32BufferAttribute(offsets, 3);
    morph.name = SHERIFF_FOLLOW_THROUGH;
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = [morph];
    object.updateMorphTargets();
  });
}

/** Repair the source rig on its runtime copy. Coordinates are in the GLB's normalized bind pose. */
export function prepareBartenderSkin(actor: Group): void {
  actor.traverse(object => {
    if (!(object instanceof SkinnedMesh)) return;
    const geometry = object.geometry;
    const position = geometry.getAttribute('position');
    const indices = geometry.getAttribute('skinIndex');
    const weights = geometry.getAttribute('skinWeight');
    if (!position || !indices || !weights || geometry.morphAttributes.position?.length) return;
    const names = object.skeleton.bones.map(bone => bone.name.replace(/^mixamorig:?/i, ''));
    const hips = names.indexOf('Hips');
    if (hips < 0) return;
    const arm = names.map(name => /Arm|Hand|Shoulder/.test(name));
    const followThrough = new Float32Array(position.count * 3);
    const seam = new Uint8Array(position.count);

    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const skirtEdge = .103 - .027 * MathUtils.smoothstep(y, .51, .62)
        + .019 * MathUtils.smoothstep(Math.abs(z), .024, .067) * (1 - MathUtils.smoothstep(y, .53, .64));
      // The export fused the fingers and skirt where they touch in the bind pose.
      // Separate that seam and keep the weights on their own side.
      if (y > .407 && y < .648) {
        const joints = [indices.getX(i), indices.getY(i), indices.getZ(i), indices.getW(i)];
        const source = [weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i)];
        const armWeight = joints.reduce((sum, joint, slot) => sum + (arm[joint] ? source[slot] : 0), 0);
        const clothing = Math.abs(x) < skirtEdge || armWeight < .10;
        seam[i] = clothing ? 1 : 2;
        const influences = new Map<number, number>();
        for (const [slot, joint] of joints.entries()) {
          if (source[slot] > 0 && Boolean(arm[joint]) !== clothing) {
            influences.set(joint, (influences.get(joint) ?? 0) + source[slot]);
          }
        }
        if (clothing || influences.size > 0) {
          if (!influences.size) influences.set(hips, 1);
          const strongest = [...influences];
          const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
          const pairs = Array.from({ length: 4 }, (_, slot) => strongest[slot] ?? [hips, 0]);
          indices.setXYZW(i, pairs[0][0], pairs[1][0], pairs[2][0], pairs[3][0]);
          weights.setXYZW(i, pairs[0][1] / total, pairs[1][1] / total, pairs[2][1] / total, pairs[3][1] / total);
        }
      }

      const chest = MathUtils.smoothstep(z, .047, .086)
        * (1 - MathUtils.smoothstep(Math.abs(y - .727), .024, .068))
        * (1 - MathUtils.smoothstep(Math.abs(x), .06, .095));
      followThrough[i * 3 + 1] = chest * .011;
      followThrough[i * 3 + 2] = chest * .003;
    }
    const faces = geometry.getIndex();
    if (faces && !Array.isArray(object.material)) {
      const kept: number[] = [];
      for (let i = 0; i < faces.count; i += 3) {
        const a = faces.getX(i), b = faces.getX(i + 1), c = faces.getX(i + 2);
        const sides = seam[a] | seam[b] | seam[c];
        if (sides !== 3) kept.push(a, b, c);
      }
      geometry.setIndex(kept);
    }
    indices.needsUpdate = weights.needsUpdate = true;
    const morph = new Float32BufferAttribute(followThrough, 3);
    morph.name = FOLLOW_THROUGH;
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = [morph];
    object.updateMorphTargets();
  });
}

export function bartenderFollowThrough(actor: Group): (weight: number) => void {
  return bindFollowThrough(actor, FOLLOW_THROUGH);
}

export function sheriffFollowThrough(actor: Group): (weight: number) => void {
  return bindFollowThrough(actor, SHERIFF_FOLLOW_THROUGH);
}

function bindFollowThrough(actor: Group, name: string): (weight: number) => void {
  const targets: { mesh: SkinnedMesh; index: number }[] = [];
  actor.traverse(object => {
    if (!(object instanceof SkinnedMesh)) return;
    const index = object.morphTargetDictionary?.[name];
    if (index !== undefined) targets.push({ mesh: object, index });
  });
  return weight => {
    for (const { mesh, index } of targets) if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = weight;
  };
}
