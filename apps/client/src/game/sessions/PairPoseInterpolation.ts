import type { PairPosition, PlayerPairPose } from '@rdo-rpg/shared';

const mix = (from: number, to: number, fraction: number) => from + (to - from) * fraction;

function position(from: PairPosition, to: PairPosition, fraction: number): PairPosition {
  return { x: mix(from.x, to.x, fraction), y: mix(from.y, to.y, fraction), z: mix(from.z, to.z, fraction) };
}

function yaw(from: number, to: number, fraction: number): number {
  const difference = to - from;
  return from + Math.atan2(Math.sin(difference), Math.cos(difference)) * fraction;
}

export function interpolatePairPose(from: PlayerPairPose, to: PlayerPairPose, fraction: number): PlayerPairPose {
  if (fraction >= 1) return to;
  const phase = to.mount.phase - from.mount.phase;
  return {
    player: { ...position(from.player, to.player, fraction), yaw: yaw(from.player.yaw, to.player.yaw, fraction) },
    mount: {
      ...position(from.mount, to.mount, fraction), yaw: yaw(from.mount.yaw, to.mount.yaw, fraction),
      speed: mix(from.mount.speed, to.mount.speed, fraction),
      phase: (1 + from.mount.phase + (phase - Math.round(phase)) * fraction) % 1,
    },
    mountState: to.mountState,
    seatBlend: mix(from.seatBlend, to.seatBlend, fraction),
  };
}
