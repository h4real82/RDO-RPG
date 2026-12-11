import { OrthographicCamera, PerspectiveCamera, Raycaster, Vector3, type Vector2, type Vector3Like } from 'three';
import type { CameraGoal } from './ContextCamera';

export class OrthographicFollowCamera {
  readonly camera: OrthographicCamera;
  private readonly shoulderCamera: PerspectiveCamera;
  private readonly shoulderOrigin = new Vector3();
  private readonly shoulderEnd = new Vector3();
  private readonly shoulderLookAt = new Vector3();
  private readonly contextTarget = new Vector3();
  private shoulderSelected = false;
  private shoulderYaw?: number;
  private shoulderTargetYaw = 0;
  private shoulderPitch = .18;
  private shoulderTargetPitch = .18;
  private shoulderHeight?: number;
  private shoulderDistance?: number;
  private shoulderOffset?: number;
  private shoulderManualTime = 0;
  private shoulderFollowingPath = false;
  private shoulderSuppressed = false;
  private readonly defaultPitch = Math.atan2(24, 18);
  private readonly minPitch = 0.45;
  private readonly maxPitch = 1.35;
  private readonly distance = Math.hypot(24, 18);

  private referenceTarget: Vector3 | undefined;
  private targetZoom = 1;
  private targetYaw = 0;
  private currentYaw = 0;
  private targetPitch = this.defaultPitch;
  private currentPitch = this.defaultPitch;
  private smoothing = false;

  private contextGoal?: CameraGoal;
  private focus?: Vector3;
  private reducedMotion = false;

  get yawRadians(): number {
    return this.currentYaw;
  }

  get pitchRadians(): number {
    return this.currentPitch;
  }

  get targetYawRadians(): number {
    return this.targetYaw;
  }

  get targetPitchRadians(): number {
    return this.targetPitch;
  }

  get activeCamera(): OrthographicCamera | PerspectiveCamera {
    return this.shoulderSelected && !this.shoulderSuppressed && !this.referenceTarget ? this.shoulderCamera : this.camera;
  }

  get actionFocusScale(): number {
    const min = this.viewHeight / 90, max = this.viewHeight / 12;
    const out = Math.max(0, Math.min(1, (this.targetZoom - min) / Math.max(.001, 1 - min)));
    const close = Math.max(0, Math.min(1, (this.targetZoom - 1) / Math.max(.001, max - 1)));
    return this.shoulderSelected ? 0 : out * (1 - close);
  }

  enableSmoothing(enabled = true): void {
    this.smoothing = enabled;
  }

  setContextGoal(goal: CameraGoal, reducedMotion = false): void {
    if (![goal.target.x, goal.target.y, goal.target.z, goal.visibleHeight].every(Number.isFinite) || goal.visibleHeight <= 0) return;
    this.contextGoal = goal;
    this.reducedMotion = reducedMotion;
  }

  constructor(aspect: number, viewHeight = 36) {
    this.viewHeight = viewHeight;
    const halfHeight = viewHeight / 2;
    this.camera = new OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, 0.1, 1000);
    this.shoulderCamera = new PerspectiveCamera(66, aspect, .065, 180);
  }

  private readonly viewHeight: number;

  resize(aspect: number): void {
    const halfHeight = this.viewHeight / 2;
    this.camera.left = -halfHeight * aspect;
    this.camera.right = halfHeight * aspect;
    this.camera.updateProjectionMatrix();
    if (this.shoulderCamera.aspect !== aspect) {
      this.shoulderCamera.aspect = aspect;
      this.shoulderCamera.updateProjectionMatrix();
    }
  }

  adjustZoom(wheelPixels: number): void {
    if (this.referenceTarget || !Number.isFinite(wheelPixels)) return;
    this.targetZoom = Math.max(
      this.viewHeight / 90,
      Math.min(this.viewHeight / 12 * 1.65,
        this.targetZoom * Math.exp(-Math.max(-10000, Math.min(10000, wheelPixels)) * 0.002))
    );
    // A small gap between switching in and out keeps trackpad input stable.
    const ratio = this.targetZoom / (this.viewHeight / 12);
    const selected = ratio >= (this.shoulderSelected ? 1.13 : 1.40);
    if (selected !== this.shoulderSelected) {
      this.shoulderYaw = undefined;
      this.shoulderHeight = undefined;
      this.shoulderDistance = undefined;
      this.shoulderOffset = undefined;
    }
    this.shoulderSelected = selected;
  }

  resetZoom(): void {
    if (!this.referenceTarget) {
      this.targetZoom = 1;
      this.shoulderSelected = false;
      this.shoulderYaw = undefined;
      this.shoulderHeight = undefined;
      this.shoulderDistance = undefined;
      this.shoulderOffset = undefined;
    }
  }

  rotate(radians: number, immediate = false): void {
    if (this.referenceTarget || !Number.isFinite(radians) || radians === 0) return;
    if (this.activeCamera === this.shoulderCamera) {
      this.initializeShoulder();
      this.shoulderManualTime = 1.5;
      this.shoulderFollowingPath = false;
      this.shoulderTargetYaw += radians;
      if (immediate || !this.smoothing || this.reducedMotion) this.shoulderYaw = this.shoulderTargetYaw;
      return;
    }
    if (immediate || !this.smoothing || this.reducedMotion) {
      this.targetYaw = (this.targetYaw + radians) % (Math.PI * 2);
      this.currentYaw = this.targetYaw;
    } else {
      this.targetYaw += radians;
    }
  }

  tilt(radians: number, immediate = false): void {
    if (this.referenceTarget || !Number.isFinite(radians)) return;
    if (this.activeCamera === this.shoulderCamera) {
      this.initializeShoulder();
      this.shoulderTargetPitch = Math.max(-.45, Math.min(.8, this.shoulderTargetPitch + radians));
      if (immediate || !this.smoothing || this.reducedMotion) this.shoulderPitch = this.shoulderTargetPitch;
      return;
    }
    const next = Math.max(this.minPitch, Math.min(this.maxPitch, this.targetPitch + radians));
    this.targetPitch = next;
    if (immediate || !this.smoothing || this.reducedMotion) {
      this.currentPitch = next;
    }
  }

  resetView(): void {
    if (this.referenceTarget) return;
    this.targetYaw = 0;
    this.targetPitch = this.defaultPitch;
    if (!this.smoothing || this.reducedMotion) {
      this.currentYaw = 0;
      this.currentPitch = this.defaultPitch;
    }
    this.resetZoom();
  }

  snapView(): void {
    this.currentYaw = this.targetYaw;
    this.currentPitch = this.targetPitch;
  }

  /** Convert screen-relative controls to PlayerController's world X / negative-Z basis. */
  getMovement(forward: number, right: number): { forward: number; right: number } {
    if (!Number.isFinite(forward) || !Number.isFinite(right)) return { forward: 0, right: 0 };
    const scale = Math.max(1, Math.hypot(forward, right));
    const yaw = this.activeCamera === this.shoulderCamera ? this.shoulderYaw ?? this.currentYaw : this.currentYaw;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    return { forward: (forward * cos + right * sin) / scale, right: (right * cos - forward * sin) / scale };
  }

  setScreenRay(ray: Raycaster, point: Vector2): void {
    ray.setFromCamera(point, this.activeCamera);
  }

  private initializeShoulder(): void {
    if (this.shoulderYaw !== undefined) return;
    this.shoulderYaw = this.shoulderTargetYaw = this.currentYaw;
    this.shoulderPitch = this.shoulderTargetPitch = .18;
    this.shoulderManualTime = 0;
    this.shoulderFollowingPath = false;
  }

  update(target: Vector3Like, deltaSeconds = 1 / 60,
    clearance?: (origin: Vector3, end: Vector3) => number, suppressShoulder = false, pathHeading?: number): void {
    this.shoulderSuppressed = suppressShoulder;
    if (suppressShoulder) {
      this.shoulderHeight = undefined;
      this.shoulderDistance = undefined;
    }
    const overviewMax = this.viewHeight / 12;
    const overviewZoom = Math.min(this.targetZoom, overviewMax);
    if (!this.referenceTarget && Number.isFinite(deltaSeconds) && deltaSeconds > 0) {
      const focusWeight = this.contextGoal?.weight ?? 1;
      const zoomFactor = this.contextGoal?.lockZoom
        ? overviewZoom + (1 - overviewZoom) * focusWeight
        : overviewZoom;
      const zoom = this.contextGoal
        ? (this.viewHeight / this.contextGoal.visibleHeight) * zoomFactor
        : overviewZoom;
      const zoomRate = this.contextGoal?.weight === undefined ? 8 : 5;
      this.camera.zoom += (zoom - this.camera.zoom) * (this.reducedMotion ? 1 : 1 - Math.exp(-zoomRate * Math.min(deltaSeconds, .5)));
      this.camera.updateProjectionMatrix();

      const yawOffset = (this.contextGoal?.yaw ?? this.targetYaw) - this.targetYaw;
      const yaw = this.targetYaw + focusWeight * Math.atan2(Math.sin(yawOffset), Math.cos(yawOffset));
      const pitch = this.targetPitch + focusWeight * ((this.contextGoal?.pitch ?? this.targetPitch) - this.targetPitch);
      if (this.smoothing && !this.reducedMotion) {
        const decay = 1 - Math.exp(-12 * Math.min(deltaSeconds, 0.5));
        this.currentYaw += (yaw - this.currentYaw) * decay;
        this.currentPitch += (pitch - this.currentPitch) * decay;
      } else {
        this.currentYaw = yaw;
        this.currentPitch = pitch;
      }
    }

    if (!this.referenceTarget && this.contextGoal) {
      this.focus ??= new Vector3(target.x, target.y, target.z);
      this.contextTarget.copy(this.contextGoal.target);
      if (this.contextGoal.contain || this.contextGoal.weight !== undefined) {
        const follow = Math.max(0, (overviewZoom - 1) / Math.max(.001, overviewMax - 1))
          * (1 - (this.contextGoal.weight ?? 0));
        this.contextTarget.lerp(target, follow);
      }
      this.focus.lerp(
        this.contextTarget,
        this.reducedMotion ? 1 : 1 - Math.exp(-6 * Math.max(0, Math.min(deltaSeconds, 0.5)))
      );
    }

    const followed = this.contextGoal && this.focus ? this.focus : target;
    const lookAt = this.referenceTarget ?? followed;

    if (!this.referenceTarget) {
      // Orthographic zoom enlarges the near-plane rectangle without moving the
      // eye. At low pitch its lower edge otherwise sinks below the terrain and
      // clips a large empty wedge across the screen. Back the eye away without
      // changing framing; retain extra clearance for buildings above the focus.
      const halfHeight=(this.camera.top-this.camera.bottom)/(2*this.camera.zoom);
      const distance=Math.max(this.distance,halfHeight/Math.tan(this.currentPitch)+18/Math.sin(this.currentPitch));
      const horizontalDist = distance * Math.cos(this.currentPitch);
      const verticalDist = distance * Math.sin(this.currentPitch);
      this.camera.position.set(
        followed.x + Math.sin(this.currentYaw) * horizontalDist,
        followed.y + verticalDist,
        followed.z + Math.cos(this.currentYaw) * horizontalDist
      );
    }

    this.camera.lookAt(lookAt.x, lookAt.y, lookAt.z);
    this.camera.updateMatrixWorld();
    if (this.activeCamera === this.shoulderCamera) {
      this.initializeShoulder();
      const dt = Math.max(0, Math.min(deltaSeconds, .1));
      const blend = (rate: number) => this.reducedMotion ? 1 : 1 - Math.exp(-rate * dt);
      const yaw = this.shoulderYaw ?? this.currentYaw;
      // Only a world-space route may steer the camera automatically. WASD
      // uses the visible camera axes and therefore cannot steer its own view.
      this.shoulderManualTime = Math.max(0, this.shoulderManualTime - dt);
      const followPath = pathHeading !== undefined && this.shoulderManualTime === 0;
      if (followPath) this.shoulderTargetYaw = pathHeading + Math.PI;
      else if (this.shoulderFollowingPath) this.shoulderTargetYaw = yaw;
      this.shoulderFollowingPath = followPath;
      const turn = this.shoulderTargetYaw - yaw;
      this.shoulderYaw = yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * blend(followPath ? 4 : 22);
      this.shoulderPitch += (this.shoulderTargetPitch - this.shoulderPitch) * blend(22);
      const sin = Math.sin(this.shoulderYaw), cos = Math.cos(this.shoulderYaw);
      this.shoulderOrigin.set(target.x, target.y + 1.64, target.z);
      const zoom = Math.max(0, (this.targetZoom / overviewMax - 1.40) / .25);
      const desiredOffset = 2.15 - .89 * zoom;
      const previousOffset = this.shoulderOffset ?? desiredOffset;
      const offset = previousOffset + (desiredOffset - previousOffset) * blend(12);
      this.shoulderOffset = offset;
      const eyeHeight = target.y + 1.76;
      const previousHeight = this.shoulderHeight ?? eyeHeight;
      this.shoulderHeight = Math.abs(previousHeight - eyeHeight) > .85
        ? eyeHeight : previousHeight + (eyeHeight - previousHeight) * blend(12);
      this.shoulderEnd.set(target.x + sin * offset + cos * .58, this.shoulderHeight, target.z + cos * offset - sin * .58);
      const distance = this.shoulderOrigin.distanceTo(this.shoulderEnd);
      const hitDistance = clearance?.(this.shoulderOrigin, this.shoulderEnd) ?? distance;
      const safeDistance = Math.max(0, Math.min(distance, hitDistance));
      const previousDistance = this.shoulderDistance ?? safeDistance;
      this.shoulderDistance = Math.min(safeDistance, previousDistance + (safeDistance - previousDistance) * blend(5));
      this.shoulderCamera.position.lerpVectors(this.shoulderOrigin, this.shoulderEnd, this.shoulderDistance / distance);
      this.shoulderLookAt.set(this.shoulderCamera.position.x - sin * 4,
        this.shoulderCamera.position.y - Math.tan(this.shoulderPitch) * 4, this.shoulderCamera.position.z - cos * 4);
      this.shoulderCamera.lookAt(this.shoulderLookAt);
      this.shoulderCamera.updateMatrixWorld();
    }
  }

  setReferencePose(position: Vector3Like, target: Vector3Like, visibleHeight = 90): void {
    const safeHeight = Number.isFinite(visibleHeight) ? Math.max(4, Math.min(500, visibleHeight)) : 90;
    this.camera.zoom = this.viewHeight / safeHeight;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(position.x, position.y, position.z);
    // A straight-down look direction is parallel to Three's default Y-up.
    // Use geographic north (-world Z) as screen up rather than lookAt's
    // perturbation fallback, which shifts roofs relative to ground outlines.
    const overhead = position.x === target.x && position.z === target.z && position.y > target.y;
    this.camera.up.set(0, overhead ? 0 : 1, overhead ? -1 : 0);
    this.referenceTarget = new Vector3(target.x, target.y, target.z);
  }

  clearReferencePose(): void {
    this.referenceTarget = undefined;
    this.camera.up.set(0, 1, 0);
    this.snapView();
  }
}
