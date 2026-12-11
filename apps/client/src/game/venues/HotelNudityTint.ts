import { Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';

export interface NudityTint {
  /** 0 = original clothes, 1 = clothes recoloured into skin. */
  set(amount: number): void;
}

export interface NudityTintOptions {
  skin: string;
  /** Band in the model's bind-pose Y (same units as the mesh POSITION). */
  lowFrom: number;
  lowTo: number;
  highFrom: number;
  highTo: number;
}

/**
 * Recolours the baked clothing of a single-mesh GLB into skin tones without
 * touching its silhouette. The model keeps every wrinkle and proportion; only
 * the albedo of the garment band is replaced (luminance is preserved so folds
 * still read as skin shading).
 */
export function applyNudityTint(root: Object3D, options: NudityTintOptions): NudityTint | undefined {
  const uniforms = {
    uNuditySkin: { value: new Color(options.skin) },
    uNudityLowFrom: { value: options.lowFrom },
    uNudityLowTo: { value: options.lowTo },
    uNudityHighFrom: { value: options.highFrom },
    uNudityHighTo: { value: options.highTo },
    uNudityAmount: { value: 0 },
  };
  let applied = false;
  const patch = (material: MeshStandardMaterial): void => {
    if (material.userData.rdoNudityTint) return;
    material.userData.rdoNudityTint = true;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vNudityY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNudityY = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uNuditySkin;
uniform float uNudityLowFrom;
uniform float uNudityLowTo;
uniform float uNudityHighFrom;
uniform float uNudityHighTo;
uniform float uNudityAmount;
varying float vNudityY;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
{
  float band = smoothstep(uNudityLowFrom, uNudityLowTo, vNudityY)
    * (1.0 - smoothstep(uNudityHighFrom, uNudityHighTo, vNudityY));
  float tint = band * uNudityAmount;
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 skinTone = uNuditySkin * (0.75 + 0.35 * lum);
  diffuseColor.rgb = mix(diffuseColor.rgb, skinTone, tint);
}`);
    };
    material.needsUpdate = true;
    applied = true;
  };
  root.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material instanceof MeshStandardMaterial) patch(material);
    }
  });
  return applied
    ? {
      set: amount => {
        uniforms.uNudityAmount.value = Math.max(0, Math.min(1, amount));
      },
    }
    : undefined;
}
