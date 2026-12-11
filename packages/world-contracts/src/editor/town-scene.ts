import { z } from 'zod';
import { vector3Schema } from './coordinates.js';

export const VALENTINE_SCENE_TARGET = 'valentine:scene';
export const VALENTINE_SCENE_DRAFT = 'draft-valentine-scene';
export const DELIVERY_WAGON_ID = 'vehicle-delivery-wagon';

export const TOWN_SCENE_MODELS: Readonly<Record<string, string>> = Object.freeze({
  'officer-malloy-sr': '/runtime/NPC/police_deputy_01.glb',
  'officer-miller': '/runtime/NPC/police_deputy_02.glb',
  'officer-cooper': '/runtime/NPC/police_deputy_03.glb',
  'officer-barnes': '/runtime/NPC/police_deputy_04.glb',
  'worker-carpenter': '/runtime/NPC/worker_carpenter.glb',
  'worker-foreman': '/runtime/NPC/worker_foreman.glb',
  'worker-helper': '/runtime/NPC/worker_helper.glb',
  'undertaker-silas': '/runtime/NPC/undertaker_silas.glb',
  [DELIVERY_WAGON_ID]: '/runtime/vehicles/vehicle_delivery_wagon_1899.glb',
  'prop-cargo-crate-wood': '/runtime/interiors/props/prop_cargo_crate_wood.glb',
  'prop-cargo-barrel-whiskey': '/runtime/interiors/props/prop_cargo_barrel_whiskey.glb',
  'prop-cargo-sack-flour': '/runtime/interiors/props/prop_cargo_sack_flour.glb',
  'prop-cargo-parcel-medicine': '/runtime/interiors/props/prop_cargo_parcel_medicine.glb',
  'prop-cargo-crate-contraband': '/runtime/interiors/props/prop_cargo_crate_contraband.glb',
});

const assetRef = (extension: RegExp) => z.object({
  url: z.string().max(400).regex(/^\/runtime\/(?:NPC|vehicles|interiors|player-models)\/(?:[A-Za-z0-9_ -]+\/)*[A-Za-z0-9_ .()-]+$/)
    .refine(value => extension.test(value), 'Asset format does not match the reference'),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

const modelRef = assetRef(/\.glb$/i);

export const sceneMaterialPresetSchema = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
  albedo: assetRef(/\.(?:png|jpe?g|webp)$/i).optional(),
}).strict();

const clips = z.object({
  idle: z.string().min(1),
  walk: z.string().min(1).optional(),
  work: z.string().min(1).optional(),
}).strict();

const sceneModelSchema = z.object({
  materialPresetId: z.string().min(1).optional(),
  asset: modelRef.optional(),
  clips: clips.optional(),
  repeatAfterSeconds: z.number().finite().positive().optional(),
  walkMetersPerSecond: z.number().finite().positive().optional(),
}).strict();

const wagonSchema = z.object({
  components: z.array(z.object({
    role: z.enum(['horse', 'driver']),
    asset: modelRef,
    anchor: z.string().min(1),
    offset: vector3Schema,
    yaw: z.number().finite(),
    clips,
  }).strict()).min(2),
  wheels: z.array(z.object({
    node: z.string().min(1),
    radius: z.number().finite().positive(),
    axis: z.enum(['x', 'y', 'z']),
  }).strict()).min(2),
}).strict();

export const townSceneChangesSchema = z.object({
  presets: z.record(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/), sceneMaterialPresetSchema).optional(),
  models: z.record(sceneModelSchema).optional(),
  wagon: wagonSchema.optional(),
}).strict().superRefine((scene, ctx) => {
  const issue = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  for (const [id, model] of Object.entries(scene.models ?? {})) {
    if (!Object.hasOwn(TOWN_SCENE_MODELS, id)) issue(['models', id], 'Unbekanntes Valentine-Modell');
    if (model.materialPresetId && !Object.hasOwn(scene.presets ?? {}, model.materialPresetId)) {
      issue(['models', id, 'materialPresetId'], 'Unbekanntes Material-Preset');
    }
    if (model.clips && !model.asset) issue(['models', id, 'clips'], 'Clips benötigen eine geprüfte Modellrevision');
    if (id.startsWith('officer-') && model.clips && !model.clips.walk) {
      issue(['models', id, 'clips'], 'Die Patrouille benötigt einen Walking-Clip');
    }
    if (id.startsWith('worker-') && model.clips && (!model.clips.walk || !model.clips.work || !model.walkMetersPerSecond)) {
      issue(['models', id, 'clips'], 'Arbeitende NPCs benötigen Walking- und Arbeitsclips mit belegter Gehgeschwindigkeit');
    }
    if (model.repeatAfterSeconds && (!id.startsWith('officer-') || !model.clips?.walk)) {
      issue(['models', id, 'repeatAfterSeconds'], 'Wiederholung benötigt eine animierte Patrouille');
    }
  }
  if (!scene.wagon) return;
  if (!scene.models?.[DELIVERY_WAGON_ID]?.asset) issue(['wagon'], 'Gespann benötigt eine geprüfte Kutschenrevision');
  const horses = scene.wagon.components.filter(component => component.role === 'horse');
  if (!horses.length || horses.some(horse => !horse.clips.walk) ||
      scene.wagon.components.filter(component => component.role === 'driver').length !== 1) {
    issue(['wagon', 'components'], 'Gespann benötigt Zugpferde mit Gangart und genau einen Kutscher');
  }
  if (new Set(scene.wagon.components.map(component => component.anchor)).size !== scene.wagon.components.length) {
    issue(['wagon', 'components'], 'Gespann-Komponenten benötigen eindeutige Anker');
  }
  if (new Set(scene.wagon.wheels.map(wheel => wheel.node)).size !== scene.wagon.wheels.length) {
    issue(['wagon', 'wheels'], 'Radknoten müssen eindeutig sein');
  }
});

export type TownSceneChanges = z.infer<typeof townSceneChangesSchema>;
export type SceneMaterialPreset = z.infer<typeof sceneMaterialPresetSchema>;

