import { type WorldManifest, worldManifestSchema } from '@rdo-rpg/world-contracts';

export class ManifestLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestLoadError';
  }
}

export async function loadValentineManifest(url = '/runtime/valentine/verified-scene/rdo_world_manifest.json'): Promise<WorldManifest> {
  let response: Response | undefined;
  try {
    response = await fetch(url);
  } catch { }
  if (!response || !response.ok) {
    const fallbackUrl = '/runtime/valentine/verified-scene/rdo_world_manifest.json';
    if (url !== fallbackUrl) {
      try {
        response = await fetch(fallbackUrl);
      } catch { }
    }
  }
  if (!response || !response.ok) {
    throw new ManifestLoadError(`World manifest request failed with ${response ? response.status : 'network error'}.`);
  }

  const payload: unknown = await response.json();
  return parseWorldManifest(payload);
}

export function parseWorldManifest(payload: unknown): WorldManifest {
  const parsed = worldManifestSchema.safeParse(payload);
  if (!parsed.success) throw new ManifestLoadError('World manifest is invalid.');
  const identities = new Set<string>();
  for (const placement of parsed.data.placements) {
    if (identities.has(placement.id)) throw new ManifestLoadError(`World manifest contains duplicate placement identity: ${placement.id}`);
    identities.add(placement.id);
  }
  // Older exports assigned the map-wide terrain to the chunk of its GLB origin.
  const landscape = parsed.data.placements.find(placement => placement.id === 'authored:valentine-landscape-2026-10-19'
    && placement.layer === 'terrain');
  if (landscape && !landscape.tags?.includes('persistent')) {
    landscape.tags = [...(landscape.tags ?? []), 'persistent'];
  }
  return parsed.data;
}
