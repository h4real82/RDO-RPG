import {
  MathUtils,
  OrthographicCamera,
  Plane,
  Raycaster,
  Vector2,
  Vector3
} from 'three';

export interface CameraControllerOptions {
  floorY: number;
  initialTarget: Vector3;
  overhead?: boolean;
}

export class EditorCameraController {
  readonly camera: OrthographicCamera;
  target: Vector3;
  floorY: number;
  overhead: boolean;

  private azimuth = Math.atan2(15, 17); // Initial ~41.4° entsprechend (x+17, z+15)
  private elevationDist = Math.hypot(17, 15); // ~22.67
  private cameraHeight = 24;
  private frustumSize = 20;

  private raycaster = new Raycaster();
  private floorPlane: Plane;
  private tempPoint = new Vector3();
  private tempVec = new Vector3();

  // Drag Orbit State
  private isRightDragging = false;
  private rightDragMoved = false;
  private lastPointerPos = new Vector2();
  private startPointerPos = new Vector2();

  constructor(camera: OrthographicCamera, options: CameraControllerOptions) {
    this.camera = camera;
    this.target = options.initialTarget.clone();
    this.floorY = options.floorY;
    this.overhead = options.overhead ?? false;
    this.floorPlane = new Plane(new Vector3(0, 1, 0), -this.floorY);

    this.updateCameraTransform();
  }

  setOverhead(overhead: boolean): void {
    if (this.overhead === overhead) return;
    this.overhead = overhead;
    this.updateCameraTransform();
  }

  setTarget(target: Vector3): void {
    this.target.copy(target);
    this.updateCameraTransform();
  }

  resize(width: number, height: number): void {
    const vertical = Math.max(this.overhead ? 20.4 : 20, 21 * height / width);
    this.frustumSize = vertical;
    this.applyFrustum(width, height);
    this.updateCameraTransform();
  }

  private applyFrustum(width: number, height: number): void {
    const halfH = this.frustumSize / 2;
    const halfW = (this.frustumSize * (width / height)) / 2;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  updateCameraTransform(): void {
    if (this.overhead) {
      this.camera.position.set(this.target.x, this.floorY + 28, this.target.z);
      this.camera.up.set(0, 0, -1);
      this.camera.lookAt(this.target.x, this.floorY, this.target.z);
    } else {
      const offsetX = Math.cos(this.azimuth) * this.elevationDist;
      const offsetZ = Math.sin(this.azimuth) * this.elevationDist;
      this.camera.position.set(
        this.target.x + offsetX,
        this.floorY + this.cameraHeight,
        this.target.z + offsetZ
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.target.x, this.floorY, this.target.z);
    }
    this.camera.updateMatrixWorld();
  }

  /**
   * Cursoranker-Zoom: Zoomt auf den Frustum der OrthographicCamera,
   * zentriert auf die Cursor-Position (NDC) statt stur ins Bildzentrum.
   */
  zoomAtCursor(ndcX: number, ndcY: number, zoomFactor: number): void {
    // 1. Finde Weltkoordinate des Cursors auf Bodenebene VOR dem Zoom
    const cursor = new Vector2(ndcX, ndcY);
    this.raycaster.setFromCamera(cursor, this.camera);
    const hitBefore = this.raycaster.ray.intersectPlane(this.floorPlane, this.tempPoint)?.clone();

    // 2. Skaliere Frustum
    const nextSize = MathUtils.clamp(this.frustumSize * zoomFactor, 3, 80);
    const actualFactor = nextSize / this.frustumSize;
    this.frustumSize = nextSize;

    this.camera.left *= actualFactor;
    this.camera.right *= actualFactor;
    this.camera.top *= actualFactor;
    this.camera.bottom *= actualFactor;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    if (!hitBefore) return;

    // 3. Finde Weltkoordinate des Cursors auf Bodenebene NACH dem Zoom
    this.raycaster.setFromCamera(cursor, this.camera);
    const hitAfter = this.raycaster.ray.intersectPlane(this.floorPlane, this.tempVec);
    if (!hitAfter) return;

    // 4. Verschiebe Kamera und Target um das Delta, sodass hitAfter wieder auf hitBefore liegt
    const deltaX = hitBefore.x - hitAfter.x;
    const deltaZ = hitBefore.z - hitAfter.z;

    this.camera.position.x += deltaX;
    this.camera.position.z += deltaZ;
    this.target.x += deltaX;
    this.target.z += deltaZ;

    this.camera.updateMatrixWorld();
  }

  // --- Rechtsdrag Orbit Handling ---

  onPointerDown(clientX: number, clientY: number, button: number): void {
    if (button === 2) {
      this.isRightDragging = true;
      this.rightDragMoved = false;
      this.startPointerPos.set(clientX, clientY);
      this.lastPointerPos.set(clientX, clientY);
    }
  }

  onPointerMove(clientX: number, clientY: number): boolean {
    if (!this.isRightDragging) return false;

    const totalDist = Math.hypot(clientX - this.startPointerPos.x, clientY - this.startPointerPos.y);
    if (totalDist > 6) {
      this.rightDragMoved = true;
    }

    if (this.rightDragMoved && !this.overhead) {
      const dx = clientX - this.lastPointerPos.x;
      // Orbit um Y
      this.azimuth -= dx * 0.008;
      this.updateCameraTransform();
    }

    this.lastPointerPos.set(clientX, clientY);
    return this.rightDragMoved;
  }

  onPointerUp(button: number): boolean {
    if (button === 2) {
      const wasDrag = this.rightDragMoved;
      this.isRightDragging = false;
      this.rightDragMoved = false;
      return wasDrag;
    }
    return false;
  }

  // --- Q / E Drehung ---

  rotateStep(direction: 'left' | 'right'): void {
    if (this.overhead) return;
    const step = Math.PI / 4; // 45 Grad
    this.azimuth += direction === 'left' ? -step : step;
    this.updateCameraTransform();
  }

  // --- WASD Pan ---

  pan(directionX: number, directionZ: number, delta = 0.5): void {
    // directionX: -1 (A/Links), +1 (D/Rechts)
    // directionZ: -1 (W/Vorne), +1 (S/Hinten)

    if (this.overhead) {
      this.target.x += directionX * delta;
      this.target.z += directionZ * delta;
      this.updateCameraTransform();
      return;
    }

    // Bestimme Kamera-Vorwärts- und Rechts-Vektoren in XZ-Ebene
    const forward = new Vector3().subVectors(this.target, this.camera.position);
    forward.y = 0;
    forward.normalize();

    const right = new Vector3();
    right.crossVectors(forward, new Vector3(0, 1, 0)).normalize();

    const moveVec = new Vector3();
    moveVec.addScaledVector(forward, -directionZ * delta);
    moveVec.addScaledVector(right, directionX * delta);

    this.target.add(moveVec);
    this.camera.position.add(moveVec);
    this.camera.updateMatrixWorld();
  }
}
