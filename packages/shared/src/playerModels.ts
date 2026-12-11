export type PlayerModelKind = 'characters' | 'horses';

export interface MountAnimationProfile {
  anatomy: 'equine' | 'feline';
  seat: { up: number; forward: number };
  stirrups: { down: number; forward: number; extraWidth: number };
  reins: { up: number; forward: number; halfWidth: number };
}

const horseContacts: MountAnimationProfile = {
  anatomy: 'equine',
  seat: { up: -.17, forward: -.42 },
  stirrups: { down: .54, forward: .18, extraWidth: .045 },
  reins: { up: .08, forward: .46, halfWidth: .21 },
};

export const mountAnimationProfiles: Record<string, MountAnimationProfile> = {
  'horse-01': horseContacts,
  'horse-02': { anatomy: 'feline', seat: { up: -.12, forward: -.43 },
    stirrups: { down: .48, forward: .12, extraWidth: .04 },
    reins: { up: .12, forward: .38, halfWidth: .24 } },
  // Fury's seat marker sits low in the source model; lift the rider contact so
  // the thighs rest above the saddle instead of sinking into its body.
  'horse-03': { ...horseContacts, seat: { up: -.14, forward: -.32 } },
  'horse-04': { ...horseContacts, seat: { up: -.14, forward: -.36 } },
  'horse-05': { ...horseContacts, seat: { up: -.15, forward: -.35 } },
  'horse-06': { ...horseContacts, seat: { up: -.15, forward: -.37 } },
  'horse-07': { ...horseContacts, seat: { up: -.15, forward: -.38 } },
  'horse-08': { ...horseContacts, seat: { up: -.14, forward: -.36 } },
};

const labels: Record<PlayerModelKind, readonly string[]> = {
  characters: ['Lucky Luke', 'Marshall Bravestarr', 'He-Man (XL)', 'Mandalorian', 'Capt. Deutschland', 'She-Ra', 'Gandalf', 'Skeletor'],
  horses: ['Thirty-Thirty', 'Battlecat', 'Fury', 'Shire', 'Andalusier', 'Einhorn', 'Paulaner', 'Zebra'],
};

export const playerModels = (['characters', 'horses'] as const).flatMap(kind => labels[kind].map((label, index) => {
  const id = `${kind === 'characters' ? 'cowboy' : 'horse'}-${String(index + 1).padStart(2, '0')}`;
  const directory = `/runtime/player-models/${kind}/${id}`;
  return { id, kind, label, url: `${directory}/model.glb`, source: `${directory}/provenance.json` };
}));

export function findPlayerModel(kind: PlayerModelKind, id: unknown) {
  return playerModels.find(model => model.kind === kind && model.id === id);
}

export interface PlayerPairSelection {
  characterId: string;
  horseId: string;
  characterColor?: string;
  characterVariantUrl?: string;
}

export const playerClothingColors = [
  { id: 'original', label: 'Originalfarbe', hex: null },
  { id: 'bordeaux', label: 'Bordeaux', hex: '#b44c52' },
  { id: 'petrol', label: 'Petrol', hex: '#309c97' },
  { id: 'ochre', label: 'Ocker', hex: '#c6a240' },
  { id: 'slate', label: 'Schieferblau', hex: '#6c8fd6' },
  { id: 'sage', label: 'Salbei', hex: '#89a253' },
  { id: 'plum', label: 'Pflaume', hex: '#a372bd' },
  { id: 'ivory', label: 'Elfenbein', hex: '#cfc6ac' },
] as const;

export function findPlayerClothingColor(id: unknown) {
  return playerClothingColors.find(color => color.id === (id ?? 'original'));
}

export interface PairPosition {
  x: number;
  y: number;
  z: number;
}

export interface MountFootprint {
  halfWidth: number;
  halfLength: number;
  height: number;
}

export interface PlayerPairSpawn {
  player: PairPosition;
  mount: PairPosition;
  footprint: MountFootprint;
}

export const PAIR_POSE_INTERVAL_MS = 66;
export const PLAYER_MOUNT_STATES = ['standing', 'mounting', 'riding', 'dismounting'] as const;
export type PlayerMountState = typeof PLAYER_MOUNT_STATES[number];

export interface PlayerPairPose {
  player: PairPosition & { yaw: number };
  mount: PairPosition & { yaw: number; speed: number; phase: number };
  mountState: PlayerMountState;
  /** Linear blend from rider ground position to the horse's saddle. */
  seatBlend: number;
}

export interface PlayerPairPoseUpdate {
  ownerId: string;
  pose: PlayerPairPose;
}

export interface JoinedPlayerPair extends PlayerPairSpawn, PlayerPairSelection {
  ownerId: string;
  pose?: PlayerPairPose;
}

export type PlayerPairJoinResult =
  | { status: 'reserved'; occupied: JoinedPlayerPair[]; characterVariantUrl?: string }
  | { status: 'conflict'; characterTaken: boolean; mountTaken: boolean; occupiedModels: PlayerPairSelection[]; variantAllocation?: boolean; appearanceExhausted?: boolean }
  | { status: 'joined'; pair: JoinedPlayerPair }
  | { status: 'invalid' | 'spawn_conflict' };

export function playerPairSpawnsOverlap(first: PlayerPairSpawn, second: PlayerPairSpawn): boolean {
  const player = { halfWidth: .3, halfLength: .3, height: 1.8 };
  const areas = (pair: PlayerPairSpawn) => [
    { point: pair.player, footprint: player }, { point: pair.mount, footprint: pair.footprint },
  ];
  return areas(first).some(a => areas(second).some(b =>
    Math.abs(a.point.x - b.point.x) < a.footprint.halfWidth + b.footprint.halfWidth
    && Math.abs(a.point.z - b.point.z) < a.footprint.halfLength + b.footprint.halfLength
    && a.point.y < b.point.y + b.footprint.height && b.point.y < a.point.y + a.footprint.height,
  ));
}

export function resolvePlayerPair(selection: Partial<PlayerPairSelection>) {
  return {
    character: findPlayerModel('characters', selection.characterId) ?? playerModels[0],
    mount: findPlayerModel('horses', selection.horseId) ?? playerModels[labels.characters.length],
    clothingColor: findPlayerClothingColor(selection.characterColor) ?? playerClothingColors[0],
  };
}
