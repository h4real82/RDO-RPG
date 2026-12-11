// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mountCharacterVariantMatrix } from './CharacterVariantMatrix';

const baseModelId = 'glb-0123456789abcdef01234567';
const assetUrl = '/runtime/valentine/character-variants/' + baseModelId + '/' + baseModelId + '_var_01.glb';
const variant = { baseModelId, variantId: 'var_01', kind: 'player', url: assetUrl,
  baseUrl: '/runtime/player-models/characters/cowboy-01/model.glb', thumbnailUrl: assetUrl.replace('.glb', '.webp'), sha256: 'a'.repeat(64) };

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('shows previews, updates occupancy and sends the selected base ID to the local generator', async () => {
  const instance = { roomId: 'room-one', occupancy: [{ entityId: 'player:one', kind: 'player', variant }] };
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) => options?.method === 'POST'
    ? Response.json({ job: { state: 'running', progress: 'Asset-Pipeline gestartet' } }, { status: 202 })
    : Response.json({ variants: [variant], instances: [instance], canGenerate: true }));
  vi.stubGlobal('fetch', fetcher);
  const details = document.createElement('details');
  const matrix = document.createElement('div');
  matrix.dataset.variantMatrix = '';
  details.open = true;
  details.append(document.createElement('summary'), matrix);
  document.body.append(details);
  const dispose = mountCharacterVariantMatrix(details, '/api/admin/assets');
  try {
    await vi.waitFor(() => expect(matrix.querySelector('[data-occupancy="Aktiv"]')).not.toBeNull());
    expect(matrix.querySelector('img')?.getAttribute('src')).toBe(variant.thumbnailUrl);
    const button = matrix.querySelector('button');
    expect(button?.disabled).toBe(false);
    button?.click();
    await vi.waitFor(() => expect(matrix.textContent).toContain('Asset-Pipeline gestartet'));
    expect(fetcher.mock.calls.find(([, options]) => options?.method === 'POST')?.[1]?.body)
      .toBe(JSON.stringify({ modelId: baseModelId, count: 1 }));
    instance.occupancy = [];
    details.dispatchEvent(new Event('toggle'));
    await vi.waitFor(() => expect(matrix.querySelector('[data-occupancy="Frei"]')).not.toBeNull(), { timeout: 4_000 });
  } finally { dispose(); }
});

it('shows unknown occupancy and hides generation when the deployment cannot run the Windows tools', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ variants: [variant], instances: [], canGenerate: false })));
  const details = document.createElement('details');
  details.open = true;
  details.innerHTML = '<div data-variant-matrix></div>';
  const dispose = mountCharacterVariantMatrix(details, '/api/admin/assets');
  try {
    await vi.waitFor(() => expect(details.querySelector('[data-occupancy="Unbekannt"]')).not.toBeNull());
    expect(details.querySelector('button')).toBeNull();
  } finally { dispose(); }
});
