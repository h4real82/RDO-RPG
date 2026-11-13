import type { AnimationClip } from 'three';

const GAIT_NAMES = new Set(['walk', 'trot', 'canter', 'gallop']);

/** Select a named gait, preferring the requested gait when several are present. */
export function selectHorseGaitClip(clips: AnimationClip[], preferred: string = 'gallop'): AnimationClip | undefined {
  const named = clips.map((clip) => ({ clip, gait: gaitName(clip.name) })).filter((entry) => entry.gait);
  return named.find((entry) => entry.gait === preferred.toLowerCase())?.clip ?? named[0]?.clip;
}

function gaitName(name: string): string | undefined {
  // Some exporters concatenate node/action labels instead of preserving separators.
  const parts = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .split(' ');
  return parts.find((part) => GAIT_NAMES.has(part));
}
