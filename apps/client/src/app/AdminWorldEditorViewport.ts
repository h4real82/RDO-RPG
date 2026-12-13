import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, TextureLoader, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { isRenderablePlacement, type EditorAssetFamily } from '@rdo-rpg/world-contracts';
import { isDetachedTarget, isEditableTarget } from '../game/input/InputTarget';
import { disposeObjectResources } from '../game/world/ResourceDisposer';
import { EditorFlyCameraController } from '../game/dev/EditorFlyCameraController';
import { applyPlacementTransform, disableTerrainVertexColorMultiplication, prepareTerrainFourLayerPreview } from '../game/ValentineRuntime';
import { DEFAULT_VALENTINE_START_POINT } from '../game/player/ValentineStartPoints';
import { isBasePlacement, selectBaseNodes } from '../game/world/BaseWorld';
import { selectHighestDrawableLod } from '../game/world/DrawableLod';
import { prepareDrawableMaterialPreview } from '../game/world/DrawableMaterialPreview';
import { loadValentineManifest } from '../game/world/ManifestLoader';
import { ModelAssetCache } from '../game/world/ModelAssetCache';
import { sceneAssetUrl } from '../game/world/SceneSource';
import { prepareSourceAppearance } from '../game/world/SourceAppearance';
import { TerrainGround } from '../game/world/TerrainGround';
import { WorldChunkManager } from '../game/world/WorldChunkManager';

export interface AdminWorldEditorViewport {
  dispose(): void;
}

async function loadAssetList(container: HTMLElement, signal: AbortSignal): Promise<void> {
  try {
    const response = await fetch('/api/admin/editor-assets', { signal, credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Asset catalog returned HTTP ${response.status}`);
    const { assets }: { assets: EditorAssetFamily[] } = await response.json();
    if (signal.aborted) return;
    const entries = assets.filter(asset =>
      asset.status === 'approved' && asset.environment === 'outdoor' && asset.productionUrl);
    if (entries.length === 0) {
      container.textContent = 'Keine freigegebenen Außenbereich-Assets.';
      return;
    }
    const list = document.createElement('ul');
    for (const asset of entries) {
      const item = document.createElement('li');
      item.textContent = asset.name;
      list.append(item);
    }
    container.replaceChildren(list);
  } catch (error) {
    if (signal.aborted) return;
    container.textContent = 'Die Assetliste konnte nicht geladen werden.';
    console.warn('World editor asset catalog could not load.', error);
  }
}

export function mountAdminWorldEditorViewport(root: HTMLElement): AdminWorldEditorViewport {
  if (!root) throw new Error('World editor viewport root is required');
  const cameraController = new EditorFlyCameraController();
  let renderer: WebGLRenderer | undefined;
  let disposed = false;
  let frame = 0;
  let previousFrame = 0;
  let observer: ResizeObserver | undefined;
  let scene: Scene | undefined;
  let world: WorldChunkManager | undefined;
  let activePointer: number | undefined;
  const cleanup: Array<() => void> = [];
  const canvasHost = root.querySelector<HTMLElement>('[data-world-canvas]');
  const status = root.querySelector<HTMLElement>('[data-world-status]');
  const coordinates = root.querySelector<HTMLOutputElement>('[data-world-coordinates]');

  const listen = (target: EventTarget | null, type: string, handler: (event: Event) => void): void => {
    if (!target) return;
    const guarded = (event: Event): void => {
      try {
        if (disposed || !event || event.defaultPrevented || isDetachedTarget(event)) return;
        handler(event);
      } catch (error) {
        console.error(`World editor ${type} failed.`, error);
      }
    };
    target.addEventListener(type, guarded);
    cleanup.push(() => target.removeEventListener(type, guarded));
  };

  if (!canvasHost || !status || !coordinates) {
    return { dispose() { disposed = true; } };
  }

  const assetRequest = new AbortController();
  const assetList = root.querySelector<HTMLElement>('[data-world-assets]');
  if (assetList) void loadAssetList(assetList, assetRequest.signal);

  try {
    const mapScene = new Scene();
    scene = mapScene;
    mapScene.background = new Color('#b7c9d6');
    const sun = new DirectionalLight('#fff0d6', 2);
    sun.position.set(-80, 120, 40);
    mapScene.add(new HemisphereLight('#fff8e9', '#867567', 1.8), sun);
    renderer = new WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', 'Valentine-Grundkarte');
    canvasHost.replaceChildren(renderer.domElement);
    const camera = new PerspectiveCamera(60, 1, 0.1, 1000);
    camera.position.copy(cameraController.position);
    cameraController.applyRotation(camera.rotation);

    const resize = (): void => {
      try {
        const width = Math.max(1, canvasHost.clientWidth);
        const height = Math.max(1, canvasHost.clientHeight);
        renderer?.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      } catch (error) {
        console.error('World editor viewport resize failed.', error);
      }
    };
    observer = new ResizeObserver(resize);
    observer.observe(canvasHost);
    resize();

    const ground = new TerrainGround();
    const roads = new TerrainGround();
    const start = DEFAULT_VALENTINE_START_POINT.position;
    let ready = false;
    const loader = new GLTFLoader();
    const textureLoader = new TextureLoader();
    const loadTexture = (url: string) => textureLoader.loadAsync(url);
    const assets = new ModelAssetCache(async asset => {
      const model = await loader.loadAsync(sceneAssetUrl(asset));
      prepareDrawableMaterialPreview(model.scene);
      await prepareSourceAppearance(model.scene, { asset, loadTexture });
      await prepareTerrainFourLayerPreview(model.scene, loadTexture);
      selectHighestDrawableLod(model.scene);
      return model;
    });
    const loadMap = async (): Promise<void> => {
      const manifest = await loadValentineManifest();
      if (disposed) return;
      const placements = manifest.placements.filter(placement =>
        isBasePlacement(placement) && isRenderablePlacement(placement) &&
        !placement.tags?.some(tag => tag === 'render:authored-replaced' || tag === 'render:physics-only'));
      world = new WorldChunkManager({ ...manifest, placements }, async placement => {
        const lease = await assets.acquire(placement.asset);
        const instance = lease.instance;
        if (disposed) {
          lease.dispose();
          return { dispose() {} };
        }
        applyPlacementTransform(instance, placement);
        selectBaseNodes(placement.id, instance);
        const surface = placement.layer === 'terrain' ? ground
          : placement.layer === 'roadsAndRails' ? roads : undefined;
        if (placement.layer === 'terrain') disableTerrainVertexColorMultiplication(instance);
        mapScene.add(instance);
        surface?.add(instance);
        return { dispose() {
          mapScene.remove(instance);
          surface?.remove(instance);
          lease.dispose();
        } };
      });
      await world.prepareSpawnRegion(start.x, start.z);
      if (disposed) return;
      const height = roads.heightAt(start.x, start.z) ?? ground.heightAt(start.x, start.z);
      if (height === undefined) throw new Error('No street surface at the Valentine spawn');
      cameraController.position.set(start.x, height + 24, start.z);
      cameraController.pitch = -Math.PI / 2 + 0.01;
      ready = true;
      status.textContent = '';
    };
    status.textContent = 'Valentine wird geladen …';
    void loadMap().catch(error => {
      if (disposed) return;
      status.textContent = 'Valentines Hauptstraße konnte nicht geladen werden.';
      console.warn('World editor map could not load.', error);
    });

    const tick = (now: number): void => {
      if (disposed || !renderer) return;
      const delta = previousFrame ? (now - previousFrame) / 1000 : 0;
      previousFrame = now;
      if (ready) {
        const { position } = cameraController.update(delta);
        camera.position.copy(position);
        cameraController.applyRotation(camera.rotation);
        const x = position.x.toFixed(4);
        const y = position.y.toFixed(2);
        const z = position.z.toFixed(4);
        const value = `Kamera · X ${x} · Y ${y} · Z ${z}`;
        if (coordinates.value !== value) coordinates.value = value;
        renderer.render(mapScene, camera);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    listen(renderer.domElement, 'contextmenu', event => event.preventDefault());
    listen(renderer.domElement, 'pointerdown', event => {
      const pointer = event as PointerEvent;
      if (pointer.button !== 2) return;
      pointer.preventDefault();
      activePointer = pointer.pointerId;
      renderer?.domElement.setPointerCapture(pointer.pointerId);
      cameraController.setRightDragging(true);
    });
    listen(renderer.domElement, 'pointermove', event => {
      const pointer = event as PointerEvent;
      if (cameraController.isRightDragging && (activePointer === undefined || pointer.pointerId === activePointer)) {
        cameraController.rotate(pointer.movementX, pointer.movementY);
      }
    });
    const releasePointer = (): void => {
      const pointer = activePointer;
      activePointer = undefined;
      cameraController.setRightDragging(false);
      try {
        if (pointer !== undefined && renderer?.domElement.hasPointerCapture(pointer)) renderer.domElement.releasePointerCapture(pointer);
      } catch (error) {
        console.error('World editor pointer release failed.', error);
      }
    };
    listen(renderer.domElement, 'pointerup', releasePointer);
    listen(renderer.domElement, 'pointercancel', releasePointer);
    listen(renderer.domElement, 'lostpointercapture', releasePointer);
    listen(window, 'keydown', event => {
      const key = event as KeyboardEvent;
      const editable = isEditableTarget(key.target) || isEditableTarget(document.activeElement);
      cameraController.keyDown(key.key, editable);
      if (!editable && ['w', 'a', 's', 'd', 'q', 'e'].includes(key.key.toLowerCase())) key.preventDefault();
    });
    listen(window, 'keyup', event => cameraController.keyUp((event as KeyboardEvent).key));
    listen(window, 'blur', () => { cameraController.clearInput(); releasePointer(); });
    listen(document, 'visibilitychange', () => {
      if (document.visibilityState !== 'visible') { cameraController.clearInput(); releasePointer(); }
    });
  } catch (error) {
    status.textContent = 'WebGL ist in diesem Browser nicht verfügbar. Die übrigen Editor-Bereiche bleiben nutzbar.';
    status.setAttribute('role', 'alert');
    console.warn('World editor viewport could not start.', error);
  }

  return {
    dispose(): void {
      if (disposed) return;
      disposed = true;
      assetRequest.abort();
      cameraController.clearInput();
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      world?.dispose();
      cleanup.forEach(stop => stop());
      const canvas = renderer?.domElement;
      if (canvas?.parentElement === canvasHost) canvasHost.removeChild(canvas);
      if (renderer) {
        try { renderer.dispose(); } catch (error) { console.error('World editor renderer cleanup failed.', error); }
      }
      if (scene) disposeObjectResources(scene);
    }
  };
}
