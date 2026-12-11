import { Color, GridHelper, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { isDetachedTarget, isEditableTarget } from '../game/input/InputTarget';
import { disposeObjectResources } from '../game/world/ResourceDisposer';
import { EditorFlyCameraController } from '../game/dev/EditorFlyCameraController';

export interface AdminWorldEditorViewport {
  dispose(): void;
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
  let activePointer: number | undefined;
  const cleanup: Array<() => void> = [];
  const canvasHost = root.querySelector<HTMLElement>('[data-world-canvas]');
  const status = root.querySelector<HTMLElement>('[data-world-status]');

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

  if (!canvasHost || !status) {
    return { dispose() { disposed = true; } };
  }

  try {
    scene = new Scene();
    scene.background = new Color('#15130f');
    scene.add(new GridHelper(40, 40, '#80653e', '#30291f'));
    renderer = new WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', 'Leere 3D-Szene');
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

    const tick = (now: number): void => {
      if (disposed || !renderer) return;
      const delta = previousFrame ? (now - previousFrame) / 1000 : 0;
      previousFrame = now;
      const motion = cameraController.update(delta);
      camera.position.copy(motion.position);
      cameraController.applyRotation(camera.rotation);
      if (scene) renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      status.textContent = 'Tastatur und Kamerasteuerung funktionieren. Die kontinuierliche 3D-Darstellung respektiert reduzierte Bewegungseinstellungen.';
    }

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
      cameraController.clearInput();
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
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
