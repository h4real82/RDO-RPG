import type { AnimationClip } from 'three';

const GAIT_NAMES = new Set(['walk', 'trot', 'canter', 'gallop']);

/** Only select clips whose names identify an actual horse gait. */
export function selectHorseGaitClip(clips: AnimationClip[]): AnimationClip | undefined {
  return clips.find((clip) => {
    const name = clip.name.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    return name.split(' ').some((part) => GAIT_NAMES.has(part));
  });
}
