// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { applyNudityTint } from './HotelNudityTint';

describe('hotel nudity tint', () => {
  it('patches standard materials and injects the skin band into the shaders', () => {
    const root = new Group();
    const material = new MeshStandardMaterial();
    root.add(new Mesh(new SphereGeometry(1), material));

    const tint = applyNudityTint(root, { skin: '#d9ab86', lowFrom: 0, lowTo: .1, highFrom: .8, highTo: .9 });
    expect(tint).toBeDefined();
    expect(material.userData.rdoNudityTint).toBe(true);

    const shader: {
      uniforms: Record<string, { value: unknown }>;
      vertexShader: string;
      fragmentShader: string;
    } = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <map_fragment>',
    };
    material.onBeforeCompile(shader as never, undefined as never);

    expect(shader.vertexShader).toContain('vNudityY = position.y');
    expect(shader.fragmentShader).toContain('uniform vec3 uNuditySkin');
    expect(shader.fragmentShader).toContain('vNudityY');
    expect(shader.fragmentShader).toContain('smoothstep(uNudityLowFrom, uNudityLowTo, vNudityY)');
    expect(shader.uniforms.uNudityAmount).toBeDefined();

    tint!.set(1);
    expect(shader.uniforms.uNudityAmount.value).toBe(1);
    tint!.set(7);
    expect(shader.uniforms.uNudityAmount.value).toBe(1);
  });

  it('ignores models without standard materials', () => {
    const root = new Group();
    expect(applyNudityTint(root, { skin: '#fff', lowFrom: 0, lowTo: 1, highFrom: 2, highTo: 3 })).toBeUndefined();
  });
});
