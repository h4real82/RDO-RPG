import { isCharacterVariantUrl, playerModels, type CharacterVariant, type CharacterVariantOccupancy } from '@rdo-rpg/shared';

interface VariantMatrixResponse {
  variants: CharacterVariant[];
  instances: { roomId: string; occupancy: CharacterVariantOccupancy[] }[];
  canGenerate: boolean;
  job?: { modelId: string; state: 'running' | 'done' | 'failed'; progress: string };
}

export function mountCharacterVariantMatrix(details: HTMLDetailsElement | null, apiBaseUrl: string): () => void {
  if (!details) return () => {};
  const matrix = details;
  const panel = details.querySelector<HTMLElement>('[data-variant-matrix]');
  if (!panel) return () => {};
  const controller = new AbortController();
  const endpoint = apiBaseUrl + '/character-variants';
  let snapshot: VariantMatrixResponse | undefined;
  let roomId = '';
  let loading = false;
  let requestingGeneration = false;
  let updateError = '';

  function element<K extends keyof HTMLElementTagNameMap>(tag: K, content?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    return node;
  }

  function render(): void {
    if (controller.signal.aborted || !panel) return;
    if (!snapshot) {
      panel.textContent = updateError || 'Varianten werden geladen …';
      return;
    }
    const toolbar = element('div');
    toolbar.className = 'rdo-variant-toolbar';
    const selectorLabel = element('label', 'Karteninstanz ');
    const selector = element('select');
    selector.setAttribute('aria-label', 'Karteninstanz');
    if (!snapshot.instances.some(instance => instance.roomId === roomId)) roomId = snapshot.instances[0]?.roomId ?? '';
    if (!roomId) selector.append(element('option', 'Keine aktive Karteninstanz'));
    for (const instance of snapshot.instances) {
      const option = element('option', instance.roomId);
      option.value = instance.roomId;
      option.selected = instance.roomId === roomId;
      selector.append(option);
    }
    selector.addEventListener('change', () => {
      try { roomId = selector.value; render(); }
      catch (error) { console.error('Karteninstanz konnte nicht gewechselt werden.', error); }
    });
    selectorLabel.append(selector);
    toolbar.append(selectorLabel);
    if (snapshot.job || updateError) {
      const status = element('span', updateError || snapshot.job?.progress);
      status.setAttribute('role', 'status');
      toolbar.append(status);
    }
    const occupancy = updateError ? undefined : snapshot.instances.find(instance => instance.roomId === roomId)?.occupancy;
    const active = new Set(occupancy?.map(entry => entry.variant.url));
    const groups = new Map<string, CharacterVariant[]>();
    for (const variant of snapshot.variants) {
      if (!isCharacterVariantUrl(variant.url) || variant.thumbnailUrl !== variant.url.replace(/\.glb$/, '.webp')) continue;
      const group = groups.get(variant.baseModelId) ?? [];
      group.push(variant);
      groups.set(variant.baseModelId, group);
    }
    const grid = element('div');
    grid.className = 'rdo-variant-groups';
    for (const [modelId, variants] of groups) {
      const base = variants[0];
      const section = element('section');
      const modelName = playerModels.find(model => model.url === base.baseUrl)?.label
        ?? base.baseUrl.split('/').at(-1)?.replace(/\.glb$/, '').replaceAll('-', ' ') ?? modelId;
      const heading = element('h3', modelName);
      section.append(heading);
      const cards = element('div');
      cards.className = 'rdo-variant-cards';
      for (const variant of variants) {
        const card = element('figure');
        const image = element('img');
        image.src = variant.thumbnailUrl;
        image.alt = modelName + ' · ' + variant.variantId;
        image.loading = 'lazy';
        image.width = image.height = 112;
        card.append(image);
        const label = occupancy ? active.has(variant.url) ? 'Aktiv' : 'Frei' : 'Unbekannt';
        const caption = element('figcaption', variant.variantId + ' · ' + label);
        caption.dataset.occupancy = label;
        card.append(caption);
        cards.append(card);
      }
      section.append(cards);
      if (snapshot.canGenerate) {
        const generate = element('button', 'Weitere Variante erzeugen');
        generate.type = 'button';
        generate.disabled = requestingGeneration || snapshot.job?.state === 'running' || variants.length >= 6;
        generate.addEventListener('click', () => {
          try { void requestGeneration(modelId); }
          catch (error) { console.error('Nachgenerierung konnte nicht gestartet werden.', error); }
        });
        section.append(generate);
      }
      grid.append(section);
    }
    if (!groups.size) grid.append(element('p', 'Keine Charaktervarianten im Katalog.'));
    panel.replaceChildren(toolbar, grid);
  }

  async function refresh(): Promise<void> {
    if (loading || !matrix.open || controller.signal.aborted) return;
    loading = true;
    let changed = false;
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      const current = await response.json() as VariantMatrixResponse;
      if (!Array.isArray(current?.variants) || !Array.isArray(current?.instances)) throw new Error('Ungültiger Variantenkatalog');
      changed = Boolean(updateError) || JSON.stringify(current) !== JSON.stringify(snapshot);
      snapshot = current;
      updateError = '';
    } catch (error) {
      if (!controller.signal.aborted) {
        changed = !updateError;
        updateError = 'Aktuelle Belegung nicht verfügbar';
      }
    } finally {
      loading = false;
      if (changed && !controller.signal.aborted) render();
    }
  }

  async function requestGeneration(modelId: string): Promise<void> {
    if (requestingGeneration || controller.signal.aborted) return;
    requestingGeneration = true;
    render();
    try {
      const response = await fetch(endpoint + '/generate', {
        method: 'POST', credentials: 'same-origin', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modelId, count: 1 }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = await response.json() as { job: VariantMatrixResponse['job'] };
      if (snapshot) snapshot.job = body.job;
      updateError = '';
    } catch (error) {
      if (!controller.signal.aborted) updateError = 'Nachgenerierung konnte nicht gestartet werden';
    } finally {
      requestingGeneration = false;
      if (!controller.signal.aborted) render();
    }
  }

  const refreshSafely = () => {
    try { void refresh().catch(error => console.error('Varianten konnten nicht geladen werden.', error)); }
    catch (error) { console.error('Varianten konnten nicht geladen werden.', error); }
  };
  details.addEventListener('toggle', refreshSafely, { signal: controller.signal });
  const timer = setInterval(refreshSafely, 2_500);
  if (details.open) refreshSafely();
  return () => { controller.abort(); clearInterval(timer); };
}
