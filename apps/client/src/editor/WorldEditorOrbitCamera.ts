import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

export interface OrbitCameraSnapshot {
  pivot: { x: number; y: number; z: number };
  yaw: number;
  pitch: number;
  distance: number;
  minDistance: number;
  maxDistance: number;
}

export interface GizmoAxisPoint {
  x: number;
  y: number;
  depth: number;
  label: 'X' | 'Y' | 'Z';
  color: string;
}

/**
 * Target-Pivot-Orbit camera for the World-Editor (exterior & interior 3D):
 * - WASD moves the ground-anchored focus pivot relative to camera yaw.
 * - Right-mouse drag orbits yaw and pitch (clamped 0.22..1.52 rad) around the pivot.
 * - Mouse wheel zooms distance exponentially toward/away from the pivot.
 * - Internal basis stays Three.js Y-up (X=gameX, Y=height, Z=-gameY).
 * - gizmoAxes() projects game/RDR axes (Z blue UP) for the viewport triad.
 */
export class WorldEditorOrbitCamera {
  readonly pivot = new Vector3(0, 0, 0);
  yaw = 0.65;
  pitch = 0.72; // ~41 deg above horizon
  distance = 42;
  minDistance = 8;
  maxDistance = 220;
  readonly minPitch = 0.22;
  readonly maxPitch = 1.52;

  private readonly pressed = new Set<string>();
  private shiftHeld = false;
  private rightDragging = false;
  private readonly tmpPos = new Vector3();

  get isRightDragging(): boolean {
    return this.rightDragging;
  }

  keyDown(key: string, editableTarget: boolean, shiftKey = false): void {
    this.shiftHeld = shiftKey;
    const normalized = key.toLowerCase();
    if (!editableTarget && ['w', 'a', 's', 'd'].includes(normalized)) {
      this.pressed.add(normalized);
    }
  }

  keyUp(key: string, shiftKey = false): void {
    this.shiftHeld = shiftKey;
    this.pressed.delete(key.toLowerCase());
  }

  setRightDragging(active: boolean): void {
    this.rightDragging = active;
  }

  orbit(deltaX: number, deltaY: number, sensitivity = 0.0055): void {
    this.yaw -= deltaX * sensitivity;
    this.pitch = MathUtils.clamp(this.pitch + deltaY * sensitivity, this.minPitch, this.maxPitch);
  }

  zoom(deltaY: number, speed = 0.0012): void {
    const factor = Math.exp(deltaY * speed);
    this.distance = MathUtils.clamp(this.distance * factor, this.minDistance, this.maxDistance);
  }

  clearInput(): void {
    this.pressed.clear();
    this.shiftHeld = false;
    this.rightDragging = false;
  }

  captureState(): OrbitCameraSnapshot {
    return {
      pivot: { x: this.pivot.x, y: this.pivot.y, z: this.pivot.z },
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
      minDistance: this.minDistance,
      maxDistance: this.maxDistance,
    };
  }

  restoreState(snapshot: OrbitCameraSnapshot): void {
    this.pivot.set(snapshot.pivot.x, snapshot.pivot.y, snapshot.pivot.z);
    this.yaw = snapshot.yaw;
    this.pitch = MathUtils.clamp(snapshot.pitch, this.minPitch, this.maxPitch);
    this.minDistance = snapshot.minDistance;
    this.maxDistance = snapshot.maxDistance;
    this.distance = MathUtils.clamp(snapshot.distance, this.minDistance, this.maxDistance);
  }

  update(deltaSeconds: number, baseSpeed = 18, groundHeightAt?: (x: number, z: number) => number | undefined): Vector3 {
    const dt = MathUtils.clamp(deltaSeconds, 0, 0.05);
    const speed = baseSpeed * (this.shiftHeld ? 2.2 : 1) * MathUtils.clamp(this.distance / 32, 0.45, 3.0);

    // Forward points from camera toward pivot on the XZ plane: (-sin(yaw), 0, -cos(yaw))
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    // Right is perpendicular on XZ: (cos(yaw), 0, -sin(yaw))
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = 0;
    let mz = 0;
    if (this.pressed.has('w')) { mx += forwardX; mz += forwardZ; }
    if (this.pressed.has('s')) { mx -= forwardX; mz -= forwardZ; }
    if (this.pressed.has('d')) { mx += rightX; mz += rightZ; }
    if (this.pressed.has('a')) { mx -= rightX; mz -= rightZ; }

    const len = Math.hypot(mx, mz);
    if (len > 0) {
      this.pivot.x += (mx / len) * speed * dt;
      this.pivot.z += (mz / len) * speed * dt;
      if (groundHeightAt) {
        const h = groundHeightAt(this.pivot.x, this.pivot.z);
        if (typeof h === 'number' && Number.isFinite(h)) {
          this.pivot.y = h;
        }
      }
    }

    return this.computeCameraPosition(this.tmpPos);
  }

  computeCameraPosition(target = new Vector3()): Vector3 {
    const cosP = Math.cos(this.pitch);
    return target.set(
      this.pivot.x + this.distance * cosP * Math.sin(this.yaw),
      this.pivot.y + this.distance * Math.sin(this.pitch),
      this.pivot.z + this.distance * cosP * Math.cos(this.yaw)
    );
  }

  applyToCamera(camera: PerspectiveCamera): void {
    const pos = this.computeCameraPosition(this.tmpPos);
    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.pivot);
  }

  /**
   * Projects game/RDR axes (X=gameX right, Y=gameY forward/-Z, Z=height/Three Y up)
   * into 2D SVG coordinates around (32, 32) for the live rotating camera gizmo.
   */
  gizmoAxes(radius = 20): GizmoAxisPoint[] {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    // Camera basis vectors in Three.js world space:
    // right = (cosY, 0, -sinY)
    // forward = (-cosP*sinY, -sinP, -cosP*cosY)
    // up = right x (-forward) = (-sinP*sinY, cosP, -sinP*cosY)
    const project = (vx: number, vy: number, vz: number, label: 'X' | 'Y' | 'Z', color: string): GizmoAxisPoint => {
      const sx = vx * cosY + vz * -sinY;
      const sy = vx * (-sinP * sinY) + vy * cosP + vz * (-sinP * cosY);
      const depth = vx * (-cosP * sinY) + vy * (-sinP) + vz * (-cosP * cosY);
      return {
        x: 32 + sx * radius,
        y: 32 - sy * radius,
        depth,
        label,
        color,
      };
    };

    const axes: GizmoAxisPoint[] = [
      project(1, 0, 0, 'X', '#DC2626'),  // gameX = Three X
      project(0, 0, -1, 'Y', '#16A34A'), // gameY = -Three Z
      project(0, 1, 0, 'Z', '#2563EB'),  // gameZ (height) = Three Y
    ];
    return axes.sort((a, b) => a.depth - b.depth);
  }
}
