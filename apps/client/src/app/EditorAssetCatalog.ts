import { AmbientLight, Box3, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { disposeObjectResources } from '../game/world/ResourceDisposer';

import type { EditorAssetFamily } from '@rdo-rpg/world-contracts';

type Asset = EditorAssetFamily;
const endpoint = '/api/admin/editor-assets';

export function mountEditorAssetCatalog(root: HTMLElement): () => void {
  const list = root.querySelector<HTMLElement>('[data-editor-asset-list]');
  const details = root.querySelector<HTMLElement>('[data-editor-asset-details]');
  const preview = root.querySelector<HTMLElement>('[data-editor-asset-preview]');
  const noticeElement = root.querySelector<HTMLElement>('[data-editor-asset-status]');
  const title = root.querySelector<HTMLElement>('[data-editor-asset-title]');
  const categories = root.querySelector<HTMLElement>('[data-editor-asset-categories]');
  const search = root.querySelector<HTMLInputElement>('[data-editor-asset-search]');
  const filter = root.querySelector<HTMLSelectElement>('[data-editor-asset-status-filter]');
  const refreshButton = root.querySelector<HTMLButtonElement>('[data-editor-asset-refresh]');
  if (!list || !details || !preview || !noticeElement || !title || !categories || !search || !filter || !refreshButton) return () => {};
  const notice = noticeElement;
  const request = new AbortController();
  let assets: Asset[] = [];
  let selected = '';
  let selectedLod = '';
  let category = '';
  let previewVersion = 0;
  let stopPreview: (() => void) | undefined;
  let busy = false;
  let readOnly = false;

  async function send(path = '', method = 'GET', body?: object) {
    const response = await fetch(endpoint + path, { method, signal: request.signal,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  function button(label: string, attribute: string, value: string, pressed?: boolean): HTMLButtonElement {
    const element = document.createElement('button');
    element.type = 'button';
    element.setAttribute(attribute, value);
    if (pressed !== undefined) element.setAttribute('aria-pressed', String(pressed));
    element.textContent = label;
    return element;
  }

  const name = (asset: Asset) => asset.name.replace(/\.glb$/i, '').replace(/_/g, ' ');
  const categoryLabel = (key: string) => ({
    furniture_rooms: 'Möbel & Räume', props_world: 'Props & Inventar', vehicles_mounts: 'Fahrzeuge & Reittiere',
    prop: 'Props & Inventar', building: 'Gebäude', terrain: 'Gelände',
  } as Record<string, string>)[key] ?? key.replaceAll('_', ' ');
  const status = (asset: Asset) => asset.status === 'approved' ? 'Freigegeben' : 'Entwurf';
  const inspect = () => assets.find(asset => asset.id === selected);
  const inspectLod = (asset?: Asset) => asset?.lods.find(lod => lod.id === selectedLod)
    ?? asset?.lods.find(lod => lod.url === asset.url && lod.url)
    ?? asset?.lods.find(lod => lod.url)
    ?? asset?.lods[0];

  const render = () => {
    const item = inspect();
    const keyword = search.value.trim().toLocaleLowerCase('de');
    const groups = [...new Set(assets.map(asset => asset.category))].sort();
    categories.replaceChildren(
      button('Alle Assets', 'data-asset-category', '', !category),
      ...groups.map(group => button(categoryLabel(group), 'data-asset-category', group, category === group)),
    );
    const visible = assets.filter(asset => (!category || asset.category === category)
      && (!filter.value || asset.status === filter.value)
      && (!keyword || (name(asset) + ' ' + asset.category).toLocaleLowerCase('de').includes(keyword)));
    list.replaceChildren(...visible.map(asset => {
      const row = button('', 'data-asset-select', asset.id, asset.id === selected);
      row.className = 'asset-studio-card';
      const thumbnail = document.createElement('span');
      thumbnail.className = 'asset-studio-thumbnail';
      if (asset.thumbnailUrl) {
        const image = document.createElement('img');
        image.loading = 'lazy';
        image.alt = '';
        image.src = asset.thumbnailUrl;
        thumbnail.append(image);
      } else {
        thumbnail.textContent = 'GLB';
        thumbnail.setAttribute('aria-hidden', 'true');
      }
      const caption = document.createElement('strong');
      caption.textContent = name(asset);
      const meta = document.createElement('small');
      const numberedLods = asset.lods.filter(lod => lod.level !== null);
      meta.textContent = [numberedLods.length ? numberedLods.length + ' von 4 LOD-Stufen' : 'Einzeldatei', status(asset)].join(' · ');
      row.append(thumbnail, caption, meta);
      return row;
    }));
    if (!visible.length && !busy) list.textContent = 'Keine Assets gefunden.';
    title.textContent = item ? name(item) : 'Asset-Inspektor';
    details.textContent = item ? '' : 'Kein Asset ausgewählt';
    refreshButton.disabled = busy || readOnly;
    if (!item) return;
    const lod = inspectLod(item);
    const lodControls = document.createElement('div');
    lodControls.className = 'asset-studio-lods';
    lodControls.setAttribute('role', 'group');
    lodControls.setAttribute('aria-label', 'Detailstufe der Vorschau');
    lodControls.append(...item.lods.map(value => {
      const control = button(value.level === null ? 'Einzeldatei' : 'LOD ' + value.level,
        'data-asset-lod', value.id, value.id === lod?.id);
      return control;
    }));
    const verified = document.createElement('p');
    verified.className = lod?.verified ? 'asset-studio-verified' : '';
    verified.textContent = lod?.verified ? 'Datei geprüft' : 'Datei nicht geprüft oder ungültig';
    const approval = document.createElement('p');
    approval.textContent = 'Freigabe: ' + status(item);
    const environment = document.createElement('p');
    environment.textContent = item.environment === 'outdoor' ? 'Außenbereich'
      : item.environment === 'indoor' ? 'Innenbereich' : 'Umgebung noch nicht bestätigt';
    details.append(lodControls, verified, approval, environment);
    const levels = new Set(item.lods.map(value => value.level));
    const missingLevels = [0, 1, 2, 3].filter(level => !levels.has(level));
    if (item.lods.some(value => value.level !== null) && missingLevels.length) {
      const missing = document.createElement('p');
      missing.className = 'asset-studio-reason';
      missing.textContent = 'Fehlende LOD-Stufen: ' + missingLevels.join(', ');
      details.append(missing);
    }
    const conflicting = item.issue === 'conflicting_lods';
    if (item.environment === 'unknown' && !conflicting && !readOnly) {
      const controls = document.createElement('div');
      controls.className = 'asset-studio-lods';
      for (const [label, value] of [['Außenbereich bestätigen', 'outdoor'], ['Innenbereich bestätigen', 'indoor']]) {
        const confirm = button(label, 'data-asset-environment', value);
        confirm.disabled = busy;
        controls.append(confirm);
      }
      details.append(controls);
    }
    const blocked = item.status !== 'approved' && (!item.releaseReady || !lod?.verified);
    const toggle = button(item.status === 'approved' ? 'Freigabe zurücknehmen' : 'Freigeben', 'data-asset-approval', '');
    toggle.className = 'asset-studio-approval';
    toggle.disabled = busy || readOnly || blocked;
    details.append(toggle);
    if (blocked || readOnly) {
      const reason = document.createElement('p');
      reason.className = 'asset-studio-reason';
      reason.textContent = conflicting ? 'Widersprüchliche LOD-Zuordnung. Quelldaten prüfen.'
        : readOnly ? 'Änderungen sind dem lokalen Admin vorbehalten.'
        : item.environment === 'unknown' ? 'Umgebung vor der Freigabe bestätigen.'
        : 'Eine gültige und geprüfte Produktionsstufe ist erforderlich.';
      details.append(reason);
    }
  };

  const showPreview = async (url?: string | null) => {
    const version = ++previewVersion;
    stopPreview?.();
    stopPreview = undefined;
    preview.textContent = url ? 'Vorschau lädt …' : 'Keine Vorschau verfügbar';
    if (!url) return;
    try {
      const { scene: model } = await new GLTFLoader().loadAsync(url);
      if (request.signal.aborted || version !== previewVersion) {
        disposeObjectResources(model);
        return;
      }
      let renderer: WebGLRenderer | undefined;
      try {
        const bounds = new Box3().setFromObject(model);
        const size = bounds.getSize(new Vector3()).length();
        if (!Number.isFinite(size) || size <= 0) throw new Error('Empty model');
        model.position.sub(bounds.getCenter(new Vector3()));
        const scene = new Scene();
        const light = new DirectionalLight(0xffffff, 3);
        light.position.set(3, 5, 4);
        scene.add(model, new AmbientLight(0xffffff, 2), light);
        const camera = new PerspectiveCamera(35, 1, size / 100, size * 20);
        camera.position.set(size, size * .7, size * 1.65);
        camera.lookAt(0, 0, 0);
        renderer = new WebGLRenderer({ alpha: true, antialias: true });
        renderer.setSize(320, 320);
        renderer.render(scene, camera);
        preview.replaceChildren(renderer.domElement);
        const activeRenderer = renderer;
        stopPreview = () => {
          disposeObjectResources(model);
          activeRenderer.dispose();
          activeRenderer.forceContextLoss();
        };
      } catch (error) {
        renderer?.dispose();
        renderer?.forceContextLoss();
        disposeObjectResources(model);
        throw error;
      }
    } catch {
      if (!request.signal.aborted && version === previewVersion) preview.textContent = 'Vorschau nicht verfügbar';
    }
  };

  async function load(initial = false) {
    busy = true;
    render();
    let message = '';
    try {
      assets = (await send('/refresh', 'POST')).assets;
      message = 'Katalog abgeglichen.';
    } catch (error) {
      if (!initial || !(error instanceof Error) || error.message !== '403') {
        message = initial ? 'Abgleich fehlgeschlagen. Letzter Katalogstand wird geladen.' : 'Katalog konnte nicht abgeglichen werden.';
        if (!initial) {
          notice.textContent = message;
          return;
        }
      } else {
        readOnly = true;
        message = 'Katalog im Lesemodus.';
      }
      try {
        assets = (await send()).assets;
      } catch {
        message = 'Katalog nicht verfügbar.';
      }
    } finally {
      busy = false;
      if (!request.signal.aborted) {
        if (!inspect()) {
          selected = assets[0]?.id ?? '';
          selectedLod = '';
        }
        notice.textContent = message;
        render();
        void showPreview(inspectLod(inspect())?.url);
      }
    }
  }

  const click = async (event: Event) => {
    if (busy || request.signal.aborted || !(event.target instanceof Element)) return;
    try {
      const target = event.target.closest('button');
      if (!target || target.disabled || !root.contains(target)) return;
      if (target.hasAttribute('data-editor-asset-refresh')) {
        await load();
        refreshButton.focus();
        return;
      }
      if (target.dataset.assetCategory !== undefined) {
        category = target.dataset.assetCategory;
        render();
        Array.from(categories.querySelectorAll('button')).find(row => row.dataset.assetCategory === category)?.focus();
        return;
      }
      if (target.dataset.assetSelect !== undefined) {
        selected = target.dataset.assetSelect;
        selectedLod = '';
        render();
        Array.from(list.querySelectorAll('button')).find(row => row.dataset.assetSelect === selected)?.focus();
        void showPreview(inspectLod(inspect())?.url);
        return;
      }
      if (target.dataset.assetLod !== undefined) {
        selectedLod = target.dataset.assetLod;
        render();
        Array.from(details.querySelectorAll('button')).find(row => row.dataset.assetLod === selectedLod)?.focus();
        void showPreview(inspectLod(inspect())?.url);
        return;
      }
      const item = inspect();
      const confirmation = target.dataset.assetEnvironment;
      if (!item || readOnly || (!confirmation && !target.hasAttribute('data-asset-approval'))) return;
      busy = true;
      render();
      try {
        const payload = confirmation ? { environment: confirmation }
          : { status: item.status === 'approved' ? 'draft' : 'approved' };
        const { asset } = await send('/' + encodeURIComponent(item.id), 'PATCH',
          { ...payload, assetRevision: item.revision }) as { asset: Asset };
        if (request.signal.aborted) return;
        assets = assets.map(row => row.id === asset.id ? asset : row);
        notice.textContent = confirmation ? 'Umgebung bestätigt.' : 'Freigabestatus gespeichert.';
      } finally {
        busy = false;
        if (!request.signal.aborted) {
          render();
          details.querySelector<HTMLButtonElement>('[data-asset-approval]:enabled')?.focus();
        }
      }
    } catch {
      if (!request.signal.aborted) notice.textContent = 'Änderung fehlgeschlagen. Katalog erneut abgleichen.';
    }
  };

  const updateFilter = (event: Event) => {
    try {
      if (request.signal.aborted || (event.target !== search && event.target !== filter)) return;
      render();
    } catch {
      notice.textContent = 'Filter konnte nicht angewendet werden.';
    }
  };

  root.addEventListener('click', click);
  root.addEventListener('input', updateFilter);
  root.addEventListener('change', updateFilter);
  void load(true);
  return () => {
    root.removeEventListener('click', click);
    root.removeEventListener('input', updateFilter);
    root.removeEventListener('change', updateFilter);
    request.abort();
    stopPreview?.();
  };
}
