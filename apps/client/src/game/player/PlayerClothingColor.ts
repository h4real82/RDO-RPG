import { Box3, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3, type Group } from 'three';

/** Use the boots and lower garment of the roster rigs for the session color. */
export function applyPlayerClothingColor(source: Group, hex: string): void {
  source.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(source);
  const height = bounds.max.y - bounds.min.y;
  if (!Number.isFinite(height) || height <= 0) return;
  const point = new Vector3();
  const color = new Color(hex);
  source.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const positions = object.geometry.getAttribute('position');
    if (!positions) return;
    const mask = new Float32Array(positions.count);
    for (let index = 0; index < positions.count; index++) {
      object.getVertexPosition(index, point).applyMatrix4(object.matrixWorld);
      const relativeHeight = (point.y - bounds.min.y) / height;
      mask[index] = Math.max(0, Math.min(1, (.17 - relativeHeight) / .04));
    }
    object.geometry.setAttribute('rdoClothingMask', new Float32BufferAttribute(mask, 1));
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      material.onBeforeCompile = shader => {
        shader.uniforms.rdoClothingColor = { value: color };
        shader.vertexShader = 'attribute float rdoClothingMask; varying float vRdoClothingMask;\n' + shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRdoClothingMask = rdoClothingMask;');
        shader.fragmentShader = 'uniform vec3 rdoClothingColor; varying float vRdoClothingMask;\n' + shader.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
            float garmentLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            vec3 tintedGarment = rdoClothingColor * (0.28 + garmentLuma * 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, tintedGarment, vRdoClothingMask * 0.84);`);
      };
    }
  });
}
