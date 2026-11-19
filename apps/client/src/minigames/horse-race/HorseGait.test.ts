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

  it('recognizes a gait token in concatenated exporter names', () => {
    const gallop = clip('HorseGallop');
    expect(selectHorseGaitClip([clip('ArmatureAction'), gallop])).toBe(gallop);
  });

  it('prefers the requested gait when multiple named gaits exist', () => {
    const walk = clip('Horse_Walk');
    const gallop = clip('Horse_Gallop');
    expect(selectHorseGaitClip([walk, gallop])).toBe(gallop);
    expect(selectHorseGaitClip([gallop, walk], 'walk')).toBe(walk);
  });

  it('does not treat generic or unrelated clips as horse gait animations', () => {
    expect(selectHorseGaitClip([clip('Animation 0'), clip('Idle'), clip('Run')])).toBeUndefined();
  });
});
