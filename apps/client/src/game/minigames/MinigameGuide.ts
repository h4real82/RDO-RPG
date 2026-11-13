export interface MinigameGuide {
  rulesVersion: string;
  image: string;
  spot: string;
  rule: string;
  controls: string;
}

/** Hide guide copy and media when the ruleset has changed since review. */
export function readMinigameGuide(variant: unknown): MinigameGuide | undefined {
  if (!variant || typeof variant !== 'object') return undefined;
  const { rulesVersion, guide } = variant as { rulesVersion?: string; guide?: Partial<MinigameGuide> };
  if (!rulesVersion || !guide || guide.rulesVersion !== rulesVersion) return undefined;
  if (!guide.image || !guide.spot || !guide.rule || !guide.controls) return undefined;
  return { rulesVersion, image: guide.image, spot: guide.spot, rule: guide.rule, controls: guide.controls };
}
