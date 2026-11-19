import { describe, expect, it } from 'vitest';
import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { EditorCameraController } from './EditorCameraController';

describe('EditorCameraController', () => {
  it('erhält die Koordinateninvarianz beim Cursoranker-Zoom', () => {
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
    const floorY = 5.0;
    const controller = new EditorCameraController(camera, {
      floorY,
      initialTarget: new Vector3(0, floorY, 0),
      overhead: false
    });
    controller.resize(800, 600);

    // Wähle einen asymmetrischen Cursorpunkt in NDC
    const ndc = new Vector2(0.45, -0.35);
    const plane = new Plane(new Vector3(0, 1, 0), -floorY);
    const raycaster = new Raycaster();

    // 1. Weltpunkt VOR dem Zoom ermitteln
    raycaster.setFromCamera(ndc, camera);
    const pointBefore = new Vector3();
    raycaster.ray.intersectPlane(plane, pointBefore);
    expect(pointBefore).toBeDefined();

    // 2. Zoom hinein
    controller.zoomAtCursor(ndc.x, ndc.y, 0.8);

    // 3. Weltpunkt NACH dem Zoom ermitteln
    raycaster.setFromCamera(ndc, camera);
    const pointAfter = new Vector3();
    raycaster.ray.intersectPlane(plane, pointAfter);

    // Der Weltpunkt unter dem Cursor MUSS identisch geblieben sein!
    expect(pointAfter.x).toBeCloseTo(pointBefore.x, 3);
    expect(pointAfter.y).toBeCloseTo(pointBefore.y, 3);
    expect(pointAfter.z).toBeCloseTo(pointBefore.z, 3);

    // 4. Zoom heraus
    controller.zoomAtCursor(ndc.x, ndc.y, 1.25);
    raycaster.setFromCamera(ndc, camera);
    const pointZoomOut = new Vector3();
    raycaster.ray.intersectPlane(plane, pointZoomOut);

    expect(pointZoomOut.x).toBeCloseTo(pointBefore.x, 3);
    expect(pointZoomOut.z).toBeCloseTo(pointBefore.z, 3);
  });

  it('unterscheidet zuverlässig zwischen Rechtsklick und Rechtsdrag-Orbit', () => {
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
    const controller = new EditorCameraController(camera, {
      floorY: 0,
      initialTarget: new Vector3(0, 0, 0)
    });

    // Fall 1: Klick mit minimaler Bewegung (<= 6px) -> Kein Drag
    controller.onPointerDown(100, 100, 2);
    const movedSmall = controller.onPointerMove(103, 102); // Distanz ~3.6px
    expect(movedSmall).toBe(false);
    const wasDragSmall = controller.onPointerUp(2);
    expect(wasDragSmall).toBe(false);

    // Fall 2: Drag mit größerer Bewegung (> 6px) -> Drag Orbit aktiv
    controller.onPointerDown(100, 100, 2);
    const movedBig = controller.onPointerMove(110, 105); // Distanz > 6px
    expect(movedBig).toBe(true);
    const wasDragBig = controller.onPointerUp(2);
    expect(wasDragBig).toBe(true);
  });

  it('rotiert Azimut um 45 Grad bei rotateStep', () => {
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
    const controller = new EditorCameraController(camera, {
      floorY: 0,
      initialTarget: new Vector3(0, 0, 0)
    });

    const posInitial = camera.position.clone();
    controller.rotateStep('left');
    const posRotated = camera.position.clone();

    // Position muss sich im XZ-Raum geändert haben, aber Höhe (Y) und Abstand zum Ziel bleiben gleich
    expect(posRotated.y).toBeCloseTo(posInitial.y, 3);
    const distInitial = Math.hypot(posInitial.x, posInitial.z);
    const distRotated = Math.hypot(posRotated.x, posRotated.z);
    expect(distRotated).toBeCloseTo(distInitial, 3);
    expect(posRotated.x).not.toBeCloseTo(posInitial.x, 2);
  });

  it('verschiebt Target und Kamera bei WASD Pan', () => {
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
    const controller = new EditorCameraController(camera, {
      floorY: 0,
      initialTarget: new Vector3(0, 0, 0)
    });

    const targetBefore = controller.target.clone();
    controller.pan(1, 0, 1.0); // Nach rechts
    expect(controller.target.x).not.toBe(targetBefore.x);
  });
});
