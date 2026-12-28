import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
} from 'three';
import type { TacticalHeatmapGrid } from './TacticalActivityAccumulator';

const heatmapVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const heatmapFragment = /* glsl */ `
  uniform sampler2D heatMap;
  uniform float opacity;
  varying vec2 vUv;
  void main() {
    float intensity = texture2D(heatMap, vUv).r;
    if (intensity < 0.03) discard;
    vec3 low = vec3(0.08, 0.72, 0.85);
    vec3 mid = vec3(1.0, 0.74, 0.24);
    vec3 high = vec3(1.0, 0.32, 0.24);
    vec3 color = intensity < 0.5
      ? mix(low, mid, intensity * 2.0)
      : mix(mid, high, (intensity - 0.5) * 2.0);
    float alpha = smoothstep(0.03, 0.9, intensity) * opacity;
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Renders the bounded XZ activity heatmap as a single GPU quad underneath routes, pins and labels.
 */
export class TacticalHeatmapLayer {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly texture: DataTexture;
  private readonly pixels: Uint8Array;
  private readonly columns: number;
  private readonly rows: number;
  private lastRevision = -1;

  constructor(bounds: { minX: number; minZ: number; maxX: number; maxZ: number; elevationY: number; columns: number; rows: number }) {
    this.columns = Math.max(1, bounds.columns);
    this.rows = Math.max(1, bounds.rows);
    this.pixels = new Uint8Array(this.columns * this.rows * 4);
    this.texture = new DataTexture(this.pixels, this.columns, this.rows, RGBAFormat, UnsignedByteType);
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.needsUpdate = true;

    const width = Math.max(1, bounds.maxX - bounds.minX);
    const depth = Math.max(1, bounds.maxZ - bounds.minZ);
    const geometry = new PlaneGeometry(width, depth);
    geometry.rotateX(-Math.PI / 2);
    const material = new ShaderMaterial({
      vertexShader: heatmapVertex,
      fragmentShader: heatmapFragment,
      uniforms: {
        heatMap: { value: this.texture },
        opacity: { value: 0.62 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.position.set(bounds.minX + width / 2, bounds.elevationY + 1.2, bounds.minZ + depth / 2);
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  update(grid: TacticalHeatmapGrid, visible: boolean): void {
    this.mesh.visible = visible && grid.maxValue > 0.01;
    if (!this.mesh.visible || grid.revision === this.lastRevision) return;
    this.lastRevision = grid.revision;
    const scale = Math.max(1, grid.maxValue);
    const count = Math.min(this.columns * this.rows, grid.values.length);
    for (let i = 0; i < count; i++) {
      const normalized = Math.max(0, Math.min(255, Math.round((grid.values[i] / scale) * 255)));
      const offset = i * 4;
      this.pixels[offset] = normalized;
      this.pixels[offset + 1] = normalized;
      this.pixels[offset + 2] = normalized;
      this.pixels[offset + 3] = 255;
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
