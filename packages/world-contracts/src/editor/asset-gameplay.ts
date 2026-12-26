export type AssetMaterialClass =
  | 'wood'
  | 'metal'
  | 'glass'
  | 'fabric'
  | 'ceramic'
  | 'stone'
  | 'organic'
  | 'leather'
  | 'paper'
  | 'rubber';

export type AssetInteractionAffordance =
  | 'pickup'
  | 'equip'
  | 'consume'
  | 'sit'
  | 'sleep'
  | 'open'
  | 'use'
  | 'loot'
  | 'inspect'
  | 'destroy'
  | 'mount'
  | 'talk';

export type AssetSocketName =
  | 'grip'
  | 'offhand'
  | 'tip'
  | 'muzzle'
  | 'holster'
  | 'sit'
  | 'interact';

export interface AssetSocketTransform {
  /** Position in Three.js Y-up meters relative to asset origin */
  position: [number, number, number];
  /** Quaternion [x, y, z, w] */
  rotation: [number, number, number, number];
  /** Recommended character bone name for attachment (e.g. DEF-hand.R) */
  boneHint?: string;
}

export interface AssetDestructionSpec {
  destructible: boolean;
  /** 0 indicates an indestructible object */
  maxHealth: number;
  materialClass: AssetMaterialClass;
  breakSoundKey?: string;
  debrisPreset?: string;
  lootTableId?: string;
  damagedVariantSlug?: string;
  destroyedVariantSlug?: string;
}

export interface AssetGameplayDefaults {
  materialClass: AssetMaterialClass;
  massKg: number;
  flammable: boolean;
  movable: boolean;
  affordances: AssetInteractionAffordance[];
  destruction: AssetDestructionSpec;
  sockets: Partial<Record<AssetSocketName, AssetSocketTransform>>;
}
