import {
  findPlayerClothingColor, findPlayerModel, PLAYER_MOUNT_STATES, playerPairSpawnsOverlap,
  type JoinedPlayerPair, type PairPosition, type PlayerPairJoinResult, type PlayerPairPose,
  type PlayerPairPoseUpdate, type PlayerPairSelection, type PlayerPairSpawn, type CharacterVariantRegistry,
} from '@rdo-rpg/shared';

/** A room owns the reservation and the committed pair for each transport session ID. */
export class PlayerPairReservations {
  private readonly selections = new Map<string, PlayerPairSelection>();
  private readonly joined = new Map<string, JoinedPlayerPair>();
  private readonly lastPoseAt = new Map<string, number>();

  constructor(private readonly withinWorld: (point: PairPosition) => boolean = () => true,
    private readonly variants?: CharacterVariantRegistry) {}

  reserve(ownerId: string, requested: Partial<PlayerPairSelection> | null): PlayerPairJoinResult {
    const existing = this.joined.get(ownerId);
    if (existing) return { status: 'joined', pair: existing };
    const character = findPlayerModel('characters', requested?.characterId);
    const mount = findPlayerModel('horses', requested?.horseId);
    const clothingColor = findPlayerClothingColor(requested?.characterColor);
    if (!character || !mount || !clothingColor) return { status: 'invalid' };
    const occupiedModels = Array.from(this.selections.entries()).filter(([id]) => id !== ownerId).map(([, pair]) => pair);
    const characterTaken = !this.variants && occupiedModels.some(pair => pair.characterId === character.id && pair.characterColor === clothingColor.id);
    const mountTaken = occupiedModels.some(pair => pair.horseId === mount.id);
    if (characterTaken || mountTaken) return { status: 'conflict', characterTaken, mountTaken, occupiedModels,
      ...(this.variants && { variantAllocation: true }) };
    const variant = this.variants?.reserve('player:' + ownerId, character.url, 'player');
    if (this.variants && !variant) {
      console.warn('[Valentine] Player appearance pool exhausted', { characterId: character.id });
      return { status: 'conflict', characterTaken: true, mountTaken: false, occupiedModels, variantAllocation: true, appearanceExhausted: true };
    }
    this.selections.set(ownerId, { characterId: character.id, horseId: mount.id, characterColor: clothingColor.id,
      ...(variant && { characterVariantUrl: variant.url }) });
    return { status: 'reserved', occupied: this.occupancy(), ...(variant && { characterVariantUrl: variant.url }) };
  }

  commit(ownerId: string, spawn: Partial<PlayerPairSpawn> | null): PlayerPairJoinResult {
    const existing = this.joined.get(ownerId);
    if (existing) return { status: 'joined', pair: existing };
    const selection = this.selections.get(ownerId);
    const player = spawn?.player, mount = spawn?.mount, footprint = spawn?.footprint;
    if (!selection || !player || !mount || !footprint
      || ![player.x, player.y, player.z, mount.x, mount.y, mount.z].every(Number.isFinite)
      || ![footprint.halfWidth, footprint.halfLength, footprint.height].every(size => Number.isFinite(size) && size >= .1 && size <= 4)
      || Math.abs(player.y - mount.y) > .45
      || Math.hypot(player.x - mount.x, player.z - mount.z) > 9
      || (Math.abs(player.x - mount.x) < footprint.halfWidth + .3 && Math.abs(player.z - mount.z) < footprint.halfLength + .3)
      || !this.withinWorld(player)) return { status: 'invalid' };
    const inside = [-1, 1].every(horizontal => [-1, 1].every(vertical => this.withinWorld({
      x: mount.x + horizontal * footprint.halfWidth, y: mount.y, z: mount.z + vertical * footprint.halfLength,
    })));
    if (!inside) return { status: 'invalid' };
    const pair: JoinedPlayerPair = {
      ...selection, ownerId, player: { x: player.x, y: player.y, z: player.z },
      mount: { x: mount.x, y: mount.y, z: mount.z },
      footprint: { halfWidth: footprint.halfWidth, halfLength: footprint.halfLength, height: footprint.height },
    };
    if (this.active().some(other => playerPairSpawnsOverlap(pair, other))) return { status: 'spawn_conflict' };
    this.joined.set(ownerId, pair);
    return { status: 'joined', pair };
  }

  isJoined(ownerId: string): boolean {
    return this.joined.has(ownerId);
  }

  updatePose(ownerId: string, value: Partial<PlayerPairPose> | null, now: number): PlayerPairPoseUpdate | undefined {
    const pair = this.joined.get(ownerId);
    if (!pair || now - (this.lastPoseAt.get(ownerId) ?? -Infinity) < 33) return;
    this.lastPoseAt.set(ownerId, now);
    const player = value?.player, mount = value?.mount;
    const mountState = value?.mountState, seatBlend = value?.seatBlend;
    if (!player || !mount || !mountState || typeof seatBlend !== 'number'
      || !PLAYER_MOUNT_STATES.includes(mountState)
      || ![player.x, player.y, player.z, player.yaw, mount.x, mount.y, mount.z, mount.yaw, mount.speed, mount.phase, seatBlend].every(Number.isFinite)
      || Math.abs(player.yaw) > Math.PI || Math.abs(mount.yaw) > Math.PI
      || mount.speed < 0 || mount.speed > 15 || mount.phase < 0 || mount.phase >= 1 || seatBlend < 0 || seatBlend > 1
      || (mountState === 'standing' && seatBlend !== 0) || (mountState === 'riding' && seatBlend !== 1)
      || (mountState !== 'standing' && (Math.hypot(player.x - mount.x, player.z - mount.z) > 3 || Math.abs(player.y - mount.y) > 1))
      || !this.withinWorld(player) || !this.withinWorld(mount)) return;
    const rider = { x: player.x, y: player.y, z: player.z, yaw: player.yaw };
    const horse = { x: mount.x, y: mount.y, z: mount.z, yaw: mount.yaw, speed: mount.speed, phase: mount.phase };
    const pose: PlayerPairPose = { player: rider, mount: horse, mountState, seatBlend };
    this.joined.set(ownerId, { ...pair, player: rider, mount: horse, pose });
    return { ownerId, pose };
  }

  active(): JoinedPlayerPair[] {
    return Array.from(this.joined.values());
  }

  /** Pre-commit collision information needed to pick a free spawn. */
  occupancy(): JoinedPlayerPair[] {
    const position = ({ x, y, z }: PairPosition) => ({ x, y, z });
    return this.active().map(({ pose: _pose, player, mount, ...pair }) =>
      ({ ...pair, player: position(player), mount: position(mount) }));
  }

  release(ownerId: string): void {
    this.variants?.release('player:' + ownerId);
    this.lastPoseAt.delete(ownerId);
    this.selections.delete(ownerId);
    this.joined.delete(ownerId);
  }
}
