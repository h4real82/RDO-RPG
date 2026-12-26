import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  SkeletonHelper,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { AdminAssetRecord } from '@rdo-rpg/shared';
import { disposeObjectResources } from '../game/world/ResourceDisposer';
import { isTextureAsset, type PreviewMode } from './AssetDetailInspector';

function esc(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openAssetFullscreenViewer(asset: AdminAssetRecord): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'rdo-am-fullscreen-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Detailbrowser: ${asset.name}`);

  const isTexture = isTextureAsset(asset);
  const textureUrl = asset.thumbnailUrl || asset.textureMaps?.albedo || (isTexture ? asset.modelPath : '') || '';
  const gp = asset.gameplayProperties ?? {};
  const hasKnownRig = Boolean(gp.hasSkin || gp.rigify || gp.hadExistingSkin);

  overlay.innerHTML = `
    <div class="rdo-am-fullscreen-shell">
      <header class="rdo-am-fullscreen-bar">
        <div class="rdo-am-fullscreen-title">
          <strong>${esc(asset.name)}</strong>
          <code>${esc(asset.slug)}</code>
        </div>
        <div class="rdo-am-fullscreen-controls">
          ${isTexture ? '' : `
            <div class="rdo-am-viewport-modes" role="group" aria-label="Darstellungsmodus">
              <button type="button" class="rdo-am-mode-pill is-active" data-fs-mode="pbr">PBR</button>
              <button type="button" class="rdo-am-mode-pill" data-fs-mode="wireframe">Wireframe</button>
            </div>
            <button type="button" class="rdo-am-mode-pill" data-fs-action="toggle-rotate" aria-pressed="false" title="Leertaste">
              ⏸ Drehung pausieren
            </button>
            <button type="button" class="rdo-am-mode-pill" data-fs-action="reset-camera" title="Taste R">
              ↺ Ansicht zurücksetzen
            </button>
            <button type="button" class="rdo-am-mode-pill" data-fs-action="toggle-light" aria-pressed="false">
              ☀ Licht: Studio
            </button>
            <label class="rdo-am-fs-toggle" data-fs-skeleton-wrap>
              <input type="checkbox" data-fs-skeleton ${hasKnownRig ? '' : 'disabled'} />
              <span data-fs-skeleton-label>${hasKnownRig ? 'Skelett anzeigen' : 'Kein Skelett'}</span>
            </label>
          `}
          <button type="button" class="rdo-am-btn-secondary" data-fs-action="close" aria-label="Vollbild schließen">
            Schließen (Esc)
          </button>
        </div>
      </header>
      <div class="rdo-am-fullscreen-stage" data-fs-stage>
        ${isTexture && textureUrl
          ? `<img src="${esc(textureUrl)}" alt="${esc(asset.name)}" class="rdo-am-fullscreen-image" />`
          : `<div class="rdo-am-viewport-placeholder">3D-Modell wird im Vollbild geladen …</div>`}
      </div>
    </div>
  `;

  let disposed = false;
  let frameId: number | undefined;
  let renderer: WebGLRenderer | undefined;
  let scene: Scene | undefined;
  let camera: PerspectiveCamera | undefined;
  let modelRoot: Group | undefined;
  let skeletonHelper: SkeletonHelper | undefined;
  let previewMode: PreviewMode = 'pbr';
  let autoRotate = true;
  let brightLight = false;
  let ambientLight: AmbientLight | undefined;
  let keyLight: DirectionalLight | undefined;
  let rimLight: DirectionalLight | undefined;
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let camDist = 2.9;

  const applyLighting = () => {
    if (!ambientLight || !keyLight || !rimLight || !scene) return;
    if (brightLight) {
      scene.background = new Color('#241e19');
      ambientLight.intensity = 1.9;
      keyLight.intensity = 2.3;
      rimLight.intensity = 1.4;
    } else {
      scene.background = new Color('#120e0b');
      ambientLight.intensity = 0.95;
      keyLight.intensity = 1.5;
      rimLight.intensity = 0.7;
    }
  };

  const resetCamera = () => {
    camDist = 2.9;
    if (modelRoot) {
      modelRoot.rotation.set(0, 0, 0);
    }
    updateCamera();
  };

  const toggleRotate = () => {
    autoRotate = !autoRotate;
    const btn = overlay.querySelector<HTMLButtonElement>('[data-fs-action="toggle-rotate"]');
    if (btn) {
      btn.setAttribute('aria-pressed', String(!autoRotate));
      btn.classList.toggle('is-active', !autoRotate);
      btn.textContent = autoRotate ? '⏸ Drehung pausieren' : '▶ Drehung fortsetzen';
    }
  };

  const applyMode = () => {
    if (!modelRoot) return;
    const wire = previewMode === 'wireframe';
    modelRoot.traverse(obj => {
      if ((obj as Mesh).isMesh) {
        const mesh = obj as Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && 'wireframe' in m) {
            (m as { wireframe: boolean }).wireframe = wire;
          }
        }
      }
    });
  };

  const updateCamera = () => {
    if (!camera) return;
    camera.position.set(camDist * 0.72, camDist * 0.52, camDist * 0.88);
    camera.lookAt(0, 0.55, 0);
  };

  const onResize = () => {
    try {
      if (!renderer || !camera) return;
      const stage = overlay.querySelector<HTMLElement>('[data-fs-stage]');
      if (!stage) return;
      const w = Math.max(stage.clientWidth, 320);
      const h = Math.max(stage.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    } catch { /* guard */ }
  };

  const close = () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    if (frameId !== undefined) cancelAnimationFrame(frameId);
    if (skeletonHelper) {
      scene?.remove(skeletonHelper);
      skeletonHelper.geometry?.dispose?.();
      skeletonHelper = undefined;
    }
    if (modelRoot) {
      disposeObjectResources(modelRoot);
      scene?.remove(modelRoot);
      modelRoot = undefined;
    }
    if (renderer) {
      try {
        renderer.dispose();
        renderer.domElement.remove();
      } catch { /* ignore */ }
      renderer = undefined;
    }
    overlay.remove();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    try {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === ' ' && !isTexture) {
        e.preventDefault();
        toggleRotate();
      } else if ((e.key === 'r' || e.key === 'R') && !isTexture) {
        resetCamera();
      }
    } catch { /* guard */ }
  };

  overlay.addEventListener('click', e => {
    try {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-fs-action="close"]')) {
        close();
        return;
      }
      if (target?.closest('[data-fs-action="toggle-rotate"]')) {
        toggleRotate();
        return;
      }
      if (target?.closest('[data-fs-action="reset-camera"]')) {
        resetCamera();
        return;
      }
      if (target?.closest('[data-fs-action="toggle-light"]')) {
        brightLight = !brightLight;
        applyLighting();
        const btn = overlay.querySelector<HTMLButtonElement>('[data-fs-action="toggle-light"]');
        if (btn) {
          btn.setAttribute('aria-pressed', String(brightLight));
          btn.classList.toggle('is-active', brightLight);
          btn.textContent = brightLight ? '☀ Licht: Hell' : '☀ Licht: Studio';
        }
        return;
      }
      const modeBtn = target?.closest<HTMLElement>('[data-fs-mode]');
      if (modeBtn) {
        previewMode = modeBtn.dataset.fsMode === 'wireframe' ? 'wireframe' : 'pbr';
        applyMode();
        overlay.querySelectorAll<HTMLElement>('[data-fs-mode]').forEach(btn => {
          btn.classList.toggle('is-active', btn.dataset.fsMode === previewMode);
        });
      }
    } catch { /* guard */ }
  });

  overlay.addEventListener('change', e => {
    try {
      const input = e.target as HTMLInputElement | null;
      if (!input?.matches('[data-fs-skeleton]')) return;
      if (skeletonHelper) {
        skeletonHelper.visible = input.checked;
      }
    } catch { /* guard */ }
  });

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);
  document.body.appendChild(overlay);

  if (!isTexture && asset.modelPath) {
    const stage = overlay.querySelector<HTMLElement>('[data-fs-stage]');
    if (stage) {
      const w = Math.max(stage.clientWidth || window.innerWidth, 400);
      const h = Math.max(stage.clientHeight || window.innerHeight - 64, 300);

      try {
        renderer = new WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);
        stage.innerHTML = '';
        stage.appendChild(renderer.domElement);

        scene = new Scene();
        scene.background = new Color('#120e0b');
        ambientLight = new AmbientLight(0xffffff, 0.95);
        scene.add(ambientLight);
        keyLight = new DirectionalLight(0xfff1dc, 1.5);
        keyLight.position.set(4, 6, 5);
        scene.add(keyLight);
        rimLight = new DirectionalLight(0xd9e8ff, 0.7);
        rimLight.position.set(-4, 3, -4);
        scene.add(rimLight);
        applyLighting();

        camera = new PerspectiveCamera(38, w / h, 0.05, 100);
        updateCamera();

        const dom = renderer.domElement;
        dom.style.cursor = 'grab';
        dom.addEventListener('pointerdown', (e: PointerEvent) => {
          isDragging = true;
          lastX = e.clientX;
          lastY = e.clientY;
          dom.style.cursor = 'grabbing';
        });
        dom.addEventListener('pointermove', (e: PointerEvent) => {
          if (!isDragging || !modelRoot) return;
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          lastX = e.clientX;
          lastY = e.clientY;
          modelRoot.rotation.y += dx * 0.01;
          modelRoot.rotation.x = Math.max(-1.0, Math.min(1.0, modelRoot.rotation.x + dy * 0.008));
        });
        const stopDrag = () => {
          isDragging = false;
          dom.style.cursor = 'grab';
        };
        dom.addEventListener('pointerup', stopDrag);
        dom.addEventListener('pointerleave', stopDrag);
        dom.addEventListener('wheel', (e: WheelEvent) => {
          e.preventDefault();
          camDist = Math.max(0.9, Math.min(8.0, camDist + e.deltaY * 0.002));
          updateCamera();
        }, { passive: false });

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.load(
          asset.modelPath,
          gltf => {
            if (disposed || !scene) {
              disposeObjectResources(gltf.scene);
              return;
            }
            const root = new Group();
            const model = gltf.scene;
            const box = new Box3().setFromObject(model);
            const size = box.getSize(new Vector3());
            const center = box.getCenter(new Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 0.001);
            const scale = 1.9 / maxDim;
            model.scale.setScalar(scale);
            model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
            root.add(model);
            scene.add(root);
            modelRoot = root;
            applyMode();

            // Detect real skeleton from loaded SkinnedMesh nodes
            let hasSkeleton = false;
            model.traverse(obj => {
              if ((obj as SkinnedMesh).isSkinnedMesh && (obj as SkinnedMesh).skeleton) {
                hasSkeleton = true;
              }
            });
            const skelInput = overlay.querySelector<HTMLInputElement>('[data-fs-skeleton]');
            const skelLabel = overlay.querySelector<HTMLElement>('[data-fs-skeleton-label]');
            if (hasSkeleton) {
              skeletonHelper = new SkeletonHelper(model);
              skeletonHelper.visible = false;
              scene.add(skeletonHelper);
              if (skelInput) skelInput.disabled = false;
              if (skelLabel) skelLabel.textContent = 'Skelett anzeigen';
            } else {
              if (skelInput) {
                skelInput.checked = false;
                skelInput.disabled = true;
              }
              if (skelLabel) skelLabel.textContent = 'Kein Skelett';
            }

            const fittedCenter = new Box3().setFromObject(root).getCenter(new Vector3());
            camera?.lookAt(fittedCenter);
          },
          undefined,
          err => {
            console.warn('[AssetFullscreenViewer] Failed to load model:', asset.modelPath, err);
            if (!disposed) {
              stage.innerHTML = `<div class="rdo-am-viewport-placeholder">Modell konnte nicht geladen werden.</div>`;
            }
          }
        );

        const tick = () => {
          if (disposed || !renderer || !scene || !camera) return;
          frameId = requestAnimationFrame(tick);
          if (modelRoot && autoRotate && !isDragging) {
            modelRoot.rotation.y += 0.0025;
          }
          renderer.render(scene, camera);
        };
        tick();
      } catch {
        stage.innerHTML = `<div class="rdo-am-viewport-placeholder">WebGL nicht verfügbar.</div>`;
      }
    }
  }

  return close;
}
