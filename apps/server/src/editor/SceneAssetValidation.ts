import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import {
  DELIVERY_WAGON_ID,
  TOWN_SCENE_MODELS,
  VALENTINE_SCENE_TARGET,
  type TownSceneChanges,
  type ValidationDiagnostic,
} from '@rdo-rpg/world-contracts';

type AssetRef = { url: string; sha256: string };

interface GlbMetadata {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: { name?: string; children?: number[]; mesh?: number; skin?: number }[];
  meshes?: { primitives?: { attributes?: { TEXCOORD_0?: number } }[] }[];
  skins?: { joints?: number[] }[];
  animations?: { name?: string; channels?: unknown[] }[];
  buffers?: { uri?: string }[];
  images?: { uri?: string }[];
}

class SceneAssetError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const runtimeRoot = resolve(__dirname, '../../../../data/runtime');
const mounts = new Set(['NPC', 'vehicles', 'interiors', 'player-models']);

async function readAsset(root: string, url: string): Promise<Buffer> {
  const segments = url.split('/');
  const mount = segments[2];
  if (segments[0] !== '' || segments[1] !== 'runtime' || !mount || !mounts.has(mount)) {
    throw new SceneAssetError('asset_outside_mount', 'Asset liegt außerhalb der öffentlichen Modellverzeichnisse.');
  }
  const mountRoot = await realpath(resolve(root, mount));
  const file = await realpath(resolve(mountRoot, ...segments.slice(3)));
  const withinMount = relative(mountRoot, file);
  if (!withinMount || withinMount === '..' || withinMount.startsWith(`..${sep}`) || isAbsolute(withinMount)) {
    throw new SceneAssetError('asset_outside_mount', 'Der Asset-Pfad verlässt sein Runtime-Verzeichnis.');
  }
  return readFile(file);
}

function parseGlb(data: Buffer): GlbMetadata {
  if (data.length < 20 || data.readUInt32LE(0) !== 0x46546c67 || data.readUInt32LE(4) !== 2 ||
      data.readUInt32LE(8) !== data.length || data.readUInt32LE(16) !== 0x4e4f534a ||
      data.readUInt32LE(12) > data.length - 20) {
    throw new SceneAssetError('invalid_glb', 'Das Modell besitzt keinen gültigen GLB-2-Header.');
  }
  try {
    const glb = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12))) as GlbMetadata;
    if (!glb || !Array.isArray(glb.scenes) || !Array.isArray(glb.nodes) || !Array.isArray(glb.meshes)) {
      throw new Error('Missing model components.');
    }
    if (glb.buffers?.some(buffer => buffer.uri !== undefined && !buffer.uri.startsWith('data:')) ||
        glb.images?.some(image => image.uri !== undefined && !image.uri.startsWith('data:'))) {
      throw new SceneAssetError('external_glb_dependency', 'Die GLB-Revision muss Puffer und Texturen selbst enthalten.');
    }
    return glb;
  } catch (error) {
    if (error instanceof SceneAssetError) throw error;
    throw new SceneAssetError('invalid_glb', 'Die GLB-Metadaten sind ungültig.');
  }
}

function sceneNodes(model: GlbMetadata): NonNullable<GlbMetadata['nodes']> {
  const pending = [...(model.scenes?.[model.scene ?? 0]?.nodes ?? [])];
  const seen = new Set<number>();
  const result: NonNullable<GlbMetadata['nodes']> = [];
  while (pending.length) {
    const index = pending.pop()!;
    const node = model.nodes?.[index];
    if (!node || seen.has(index)) continue;
    seen.add(index);
    result.push(node);
    pending.push(...(node.children ?? []));
  }
  return result;
}

function isValidTexture(data: Buffer, url: string): boolean {
  if (/\.png$/i.test(url)) return data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  if (/\.jpe?g$/i.test(url)) return data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
  return data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
}

export async function validateTownSceneAssets(scene: TownSceneChanges, root = runtimeRoot): Promise<ValidationDiagnostic[]> {
  const errors: ValidationDiagnostic[] = [];
  const report = (code: string, path: string, message: string): void => {
    errors.push({ code, path, message, severity: 'error', targetId: VALENTINE_SCENE_TARGET });
  };

  const load = async (url: string, hash: string | undefined, path: string): Promise<Buffer | undefined> => {
    try {
      const data = await readAsset(root, url);
      if (hash && hash !== createHash('sha256').update(data).digest('hex')) {
        throw new SceneAssetError('asset_hash_mismatch', 'Die Datei stimmt nicht mit ihrer geprüften Revision überein.');
      }
      return data;
    } catch (error) {
      if (error instanceof SceneAssetError) report(error.code, path, error.message);
      else report('asset_unavailable', path, `Keine Runtime-Datei für ${url} verfügbar.`);
    }
  };

  const readModel = async (url: string, hash: string | undefined, path: string): Promise<GlbMetadata | undefined> => {
    const data = await load(url, hash, path);
    if (!data) return;
    try {
      return parseGlb(data);
    } catch (error) {
      if (!(error instanceof SceneAssetError)) throw error;
      report(error.code, path, error.message);
    }
  };

  const requireClips = (model: GlbMetadata, names: readonly string[], path: string): void => {
    if (!sceneNodes(model).some(node => node.mesh !== undefined && node.skin !== undefined &&
        (model.skins?.[node.skin]?.joints?.length ?? 0) > 0)) {
      report('missing_asset_rig', path, 'Das Modell enthält kein verwendbares Rig.');
    }
    for (const name of new Set(names)) {
      if (model.animations?.filter(clip => clip.name === name && (clip.channels?.length ?? 0) > 0).length !== 1) {
        report('missing_or_ambiguous_clip', path, `Animationsclip "${name}" fehlt oder ist mehrdeutig.`);
      }
    }
  };

  for (const [id, preset] of Object.entries(scene.presets ?? {})) {
    if (!preset.albedo) continue;
    const path = `scene.presets.${id}.albedo`;
    const texture = await load(preset.albedo.url, preset.albedo.sha256, path);
    if (texture && !isValidTexture(texture, preset.albedo.url)) {
      report('invalid_texture', path, 'Die Datei entspricht keinem unterstützten Texturformat.');
    }
  }

  let wagon: GlbMetadata | undefined;
  for (const [id, entry] of Object.entries(scene.models ?? {})) {
    const path = `scene.models.${id}`;
    const model = await readModel(entry.asset?.url ?? TOWN_SCENE_MODELS[id], entry.asset?.sha256, path);
    if (!model) continue;
    if (id === DELIVERY_WAGON_ID) wagon = model;
    if (entry.clips) requireClips(model, Object.values(entry.clips), `${path}.clips`);
    const preset = entry.materialPresetId ? scene.presets?.[entry.materialPresetId] : undefined;
    if (!preset?.albedo) continue;
    const primitives = sceneNodes(model).flatMap(node => node.mesh === undefined ? [] : model.meshes?.[node.mesh]?.primitives ?? []);
    if (!primitives.length || primitives.some(primitive => !Number.isInteger(primitive.attributes?.TEXCOORD_0))) {
      report('missing_asset_uv', path, 'Die Texturzuweisung benötigt UV-Koordinaten am Modell.');
    }
  }

  if (scene.wagon) {
    const wagonNodes = wagon ? sceneNodes(wagon) : [];
    const requireNode = (name: string, path: string): void => {
      if (wagon && wagonNodes.filter(node => node.name === name).length !== 1) {
        report('missing_or_ambiguous_node', path, `Kutschenknoten "${name}" fehlt oder ist mehrdeutig.`);
      }
    };
    for (const [index, component] of scene.wagon.components.entries()) {
      const path = `scene.wagon.components.${index}`;
      requireNode(component.anchor, `${path}.anchor`);
      const model = await readModel(component.asset.url, component.asset.sha256, `${path}.asset`);
      if (model) requireClips(model, Object.values(component.clips), `${path}.clips`);
    }
    for (const [index, wheel] of scene.wagon.wheels.entries()) {
      requireNode(wheel.node, `scene.wagon.wheels.${index}.node`);
    }
  }
  return errors;
}
