import {
  AnimationMixer, Mesh, MeshStandardMaterial, SkinnedMesh, SRGBColorSpace, TextureLoader,
  type AnimationAction, type Object3D, type Texture,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SceneMaterialPreset } from '@rdo-rpg/world-contracts';

interface AssetRef { url: string; sha256: string }

async function verifiedBytes(asset: AssetRef, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(asset.url, { cache: 'no-store', signal });
  if (!response.ok) throw new Error(`Asset fehlt (${response.status}): ${asset.url}`);
  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== asset.sha256) throw new Error(`Asset-Revision stimmt nicht: ${asset.url}`);
  signal.throwIfAborted();
  return bytes;
}

export async function loadVerifiedModel(loader: GLTFLoader, asset: AssetRef, signal: AbortSignal): Promise<GLTF> {
  const bytes = await verifiedBytes(asset, signal);
  return loader.parseAsync(bytes, asset.url.slice(0, asset.url.lastIndexOf('/') + 1));
}

export async function applyScenePreset(
  model: Object3D, preset: SceneMaterialPreset, name: string, signal: AbortSignal,
): Promise<void> {
  const meshes: Mesh[] = [];
  model.traverse(node => { if (node instanceof Mesh) meshes.push(node); });
  if (!meshes.length) throw new Error('Modell hat keine renderbare Geometrie');
  if (preset.albedo && meshes.some(mesh => !mesh.geometry.getAttribute('uv'))) {
    throw new Error('Textur benötigt UV-Koordinaten');
  }

  let map: Texture | undefined;
  if (preset.albedo) {
    const bytes = await verifiedBytes(preset.albedo, signal);
    const url = URL.createObjectURL(new Blob([bytes]));
    try {
      map = await new TextureLoader().loadAsync(url);
      map.colorSpace = SRGBColorSpace;
      map.flipY = false;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Preserve the remaining PBR channels and skin-compatible mesh materials.
  const replaced = new Map<import('three').Material, MeshStandardMaterial>();
  const replace = (original: import('three').Material) => {
    let material = replaced.get(original);
    if (!material) {
      material = original instanceof MeshStandardMaterial ? original.clone() : new MeshStandardMaterial();
      material.name = name;
      material.color.set(preset.color);
      material.roughness = preset.roughness;
      material.metalness = preset.metalness;
      if (map) material.map = map;
      material.needsUpdate = true;
      replaced.set(original, material);
    }
    return material;
  };
  for (const mesh of meshes) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(replace) : replace(mesh.material);
  const usedTextures = new Set([...replaced.values()].flatMap(material => Object.values(material))
    .filter(value => value?.isTexture));
  const unusedTextures = new Set<import('three').Texture>();
  for (const original of replaced.keys()) {
    for (const value of Object.values(original)) if (value?.isTexture && !usedTextures.has(value)) unusedTextures.add(value);
    original.dispose();
  }
  unusedTextures.forEach(texture => texture.dispose());
}

export class SceneActorMotion {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private active?: AnimationAction;

  constructor(model: GLTF, clips: { idle: string; walk?: string; work?: string }) {
    let rigged = false;
    model.scene.traverse(node => { if (node instanceof SkinnedMesh) rigged = true; });
    if (!rigged) throw new Error('Modell hat kein Skin-Rig');

    this.mixer = new AnimationMixer(model.scene);
    for (const [state, name] of Object.entries(clips)) {
      const clip = model.animations.find(candidate => candidate.name === name);
      if (!clip) throw new Error(`Animationsclip fehlt: ${name}`);
      this.actions.set(state, this.mixer.clipAction(clip));
    }
    this.play('idle');
  }

  play(state: 'idle' | 'walk' | 'work'): void {
    const next = this.actions.get(state) ?? this.actions.get('idle');
    if (!next || next === this.active) return;
    next.reset().setEffectiveWeight(1).play();
    if (this.active) next.crossFadeFrom(this.active, 0.2, false);
    this.active = next;
  }

  update(delta: number): void { this.mixer.update(delta); }
  dispose(): void { this.mixer.stopAllAction(); }
}

