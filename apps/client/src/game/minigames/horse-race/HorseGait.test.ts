import { AnimationClip, NumberKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import { selectHorseGaitClip } from './HorseGait';

const clip = (name: string) => new AnimationClip(name, 1, [
  new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1]),
]);

describe('selectHorseGaitClip', () => {
  it('selects a clip explicitly named for a horse gait', () => {
    const gallop = clip('Horse_Gallop');
    expect(selectHorseGaitClip([clip('Animation 0'), gallop])).toBe(gallop);
  });

  it('does not treat generic or unrelated clips as horse gait animations', () => {
    expect(selectHorseGaitClip([clip('Animation 0'), clip('Idle'), clip('Run')])).toBeUndefined();
  });
});
