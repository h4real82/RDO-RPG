import {
  Color,
  Euler,
  Group,
  MathUtils,
  PerspectiveCamera,
  PointLight,
  Quaternion,
  Scene,
  SpotLight,
  Vector3,
  type Object3D
} from 'three';
import { MazdaVehicleAudio } from './MazdaVehicleAudio';
import { applyBarnFindPatina } from './BarnFindPatina';
import { SparkEmitter } from './SparkEmitter';
import { RADIO_STATIONS, type VehicleRole } from './MazdaVehicleDialog';
import type { VehicleEscortService, VehicleSeat } from './VehicleEscortService';
import type { TerrainGround } from '../world/TerrainGround';
import type { PlayerController } from '../player/PlayerController';
import type { CowboyAvatar } from '../player/CowboyAvatar';

export type VehicleCameraMode = 'cockpit' | 'chase' | 'overhead';

/** Driver, front passenger and the three-place rear bench. */
export const VEHICLE_SEAT_CAPACITY = 5;
/** Rear-bench places that must all be taken before the body scrapes. */
export const REAR_BENCH_SEATS = 3;
/** Every place taken: the barn-find drags its rear arches. */
export const OVERLOAD_OCCUPANCY = VEHICLE_SEAT_CAPACITY;
/** All five places, in seating order. */
export const VEHICLE_SEATS: readonly VehicleSeatRole[] = [
  'driver',
  'passenger',
  'back-left',
  'back-middle',
  'back-right'
];

export type VehicleSeatRole = 'driver' | VehicleSeat;

/** How far the loaded rear drops and pitches with a full bench. */
const REAR_SAG_DROP = 0.085;
const REAR_SAG_PITCH = 0.055;
/** Below this forward speed the arches do not scrape. */
const SPARK_MIN_SPEED = 0.9;
/** Gap between two spark crackle sounds. */
const SPARK_SOUND_INTERVAL = 0.32;

type VehiclePosition = { x: number; y: number; z: number };

export interface VehicleControllerOptions {
  scene: Scene;
  ground: TerrainGround;
  audio: MazdaVehicleAudio;
  player: PlayerController;
  avatar: CowboyAvatar;
  root: HTMLElement;
  blocksMotion?: (from: VehiclePosition, to: VehiclePosition) => boolean;
  onExit?: () => void;
  onHealPlayer?: () => void;
}

/**
 * Full 3D Interactive Vehicle Controller for Mazda 323F:
 * - 3D physics movement along Valentine roads and terrain elevation
 * - First-Person Cockpit Camera inside driver seat with German LHD dashboard view
 * - Third-Person Chase Camera toggle ([V])
 * - Pop-up headlights ([R]) with dual forward spotlights
 * - Realistic racing engine audio with RPM tracking ([W/S])
 * - Dual-tone horn ([H])
 * - Radio station changer ([M])
 * - Overload rear wheel sparks with passengers
 * - Hotel Escort & Sheriff Double-Escort missions with localized censorship mosaic
 */
export class MazdaVehicleController {
  private isDrivingActive = false;
  private cameraMode: VehicleCameraMode = 'cockpit';
  private carGroup?: Group;
  private cockpitCamera: PerspectiveCamera;
  private speed = 0; // m/s
  private maxSpeed = 16.5; // ~60 km/h
  private carYaw = 0.1745; // Start heading matching shed
  private steerAngle = 0;
  private lookYaw = 0;
  private areHeadlightsUp = false;
  private leftHeadlight?: SpotLight;
  private rightHeadlight?: SpotLight;
  private radioIndex = 0;
  private isRadioOn = true;
  private backseatCount = 0; // 0-3
  private occupiedSeats: VehicleSeatRole[] = [];
  private rearSag = 0;
  private sparkEmitter?: SparkEmitter;
  private sparkSoundCooldown = 0;
  private hudElement?: HTMLElement;
  private escortPromptElement?: HTMLElement;
  private escort?: VehicleEscortService;
  private seat: VehicleRole = 'driver';

  // Car position
  private position = new Vector3(-297.48, 118.67, -821.73);

  constructor(private readonly options: VehicleControllerOptions) {
    const aspect = typeof window !== 'undefined' ? window.innerWidth / window.innerHeight : 16 / 9;
    this.cockpitCamera = new PerspectiveCamera(68, aspect, 0.05, 450);
  }

  get isDriving(): boolean {
    return this.isDrivingActive;
  }

  get camera(): PerspectiveCamera {
    return this.cockpitCamera;
  }

  /**
   * Wires the discoverable in-world escort service. The controller only asks it
   * for a prompt while parked; nothing about the stops is listed anywhere else.
   */
  setEscort(service: VehicleEscortService): void {
    this.escort = service;
  }

  get currentSeat(): VehicleRole {
    return this.seat;
  }

  /** Places currently taken, the driver included (0-5). */
  get seatCount(): number {
    return this.occupiedSeats.length;
  }

  /** Rear-bench places currently taken (0-3). */
  get rearOccupancy(): number {
    return this.backseatCount;
  }

  /** True only with all five places taken: the body drags on the rear arches. */
  get isOverloaded(): boolean {
    return this.hasOverloadedRearBench;
  }

  /** Diagnostics for the dev-preview hook and the unit tests. */
  get overloadState(): { seats: number; rear: number; overloaded: boolean; sag: number;
    sparks: { emitting: boolean; particles: number; intensity: number;
      sample?: { x: number; y: number; z: number; visible: boolean; color: string; size: number } } } {
    return {
      seats: this.seatCount,
      rear: this.rearOccupancy,
      overloaded: this.hasOverloadedRearBench,
      sag: this.rearSag,
      sparks: {
        emitting: this.sparkEmitter?.isEmitting ?? false,
        particles: this.sparkEmitter?.particlesAlive ?? 0,
        intensity: this.sparkEmitter?.intensity ?? 0,
        sample: this.sparkEmitter?.sample()
      }
    };
  }

  /**
   * Declares which of the five places are taken. A full car is
   * `['driver','passenger','back-left','back-middle','back-right']`; duplicates
   * and unknown places are ignored so the escort service can report freely.
   */
  setOccupancy(seats: readonly VehicleSeatRole[]): void {
    const taken = VEHICLE_SEATS.filter((seat) => seats.includes(seat));
    this.occupiedSeats = [...taken];
    this.backseatCount = taken.filter((seat) => seat !== 'driver' && seat !== 'passenger').length;
    this.updateHud();
  }

  /** All three rear places plus driver and passenger: the arches start scraping. */
  private get hasOverloadedRearBench(): boolean {
    return this.backseatCount >= REAR_BENCH_SEATS && this.occupiedSeats.length >= OVERLOAD_OCCUPANCY;
  }

  /** The parked/lifted car group, used to parent boarding passengers. */
  get carObject(): Group | undefined {
    return this.carGroup;
  }

  /** Current world pose of the barn-find (dev/test inspection and [F] prompts). */
  get vehiclePose(): { x: number; y: number; z: number; yaw: number; speed: number } {
    return { x: this.position.x, y: this.position.y, z: this.position.z, yaw: this.carYaw, speed: this.speed };
  }

  get escortState(): { phase: string; walkers: number; stops: number; dwell: number; prompt?: string; spent: string[] } | undefined {
    if (!this.escort) return undefined;
    const diagnostics = this.escort.diagnostics;
    return {
      phase: this.escort.phaseState,
      walkers: this.escort.pedestrianCount,
      stops: diagnostics.stops,
      dwell: diagnostics.dwell,
      prompt: diagnostics.prompt,
      spent: diagnostics.spent
    };
  }

  /**
   * Dev-preview relocation of the driving car. Only valid while driving; it keeps
   * the mesh, the fold-out lights and the escort proximity in sync.
   */
  placeVehicle(position: { x: number; y: number; z: number }, yaw?: number): void {
    if (!this.isDrivingActive) return;
    this.position.set(position.x, position.y, position.z);
    if (typeof yaw === 'number' && Number.isFinite(yaw)) this.carYaw = yaw;
    this.speed = 0;
    if (this.carGroup) {
      this.carGroup.position.copy(this.position);
      this.carGroup.rotation.y = this.carYaw;
    }
    this.options.player.position.x = this.position.x;
    this.options.player.position.y = this.position.y;
    this.options.player.position.z = this.position.z;
    this.updateCamera(0);
  }

  setCarMesh(car: Group): void {
    this.carGroup = car;
    // The barn-find GLB is authored as a child of the shed room group, which
    // already carries the shed's world position and yaw. Keep it parked inside
    // that room so it hides together with the shed instead of floating over the
    // map from far away; only lift it into world space when driving starts.
    const world = car.getWorldPosition(new Vector3());
    this.position.copy(world);
    this.carYaw = this.worldYaw(car);
    applyBarnFindPatina(car);
    this.setupHeadlights();
    // The shower lives in world space (the room fixture scales the GLB), so it is
    // attached to the scene once and then fed the car pose every frame.
    if (!this.sparkEmitter) this.sparkEmitter = new SparkEmitter({ scene: this.options.scene });
  }

  /** Reads the yaw a (possibly nested) car currently has in world space. */
  private worldYaw(object: Object3D): number {
    return new Euler().setFromQuaternion(object.getWorldQuaternion(new Quaternion()), 'YXZ').y;
  }

  /**
   * Transform-preserving lift from the positioned shed room into world space.
   * Without this the driving controller would stack the room offset on top of
   * its absolute coordinates and teleport the car out of the map.
   */
  private liftIntoWorld(): void {
    const car = this.carGroup;
    if (!car || car.parent === this.options.scene) return;
    try {
      this.options.scene.attach(car);
    } catch (error) {
      console.error('[MazdaVehicleController] Could not lift car into world space.', error);
    }
  }

  private setupHeadlights(): void {
    if (!this.carGroup || this.leftHeadlight) return;

    // Dual warm amber pop-up headlights
    this.leftHeadlight = new SpotLight(0xffe6a3, 0, 35, Math.PI / 6, 0.45, 1.2);
    this.leftHeadlight.position.set(-0.55, 0.65, 1.95);
    this.leftHeadlight.target.position.set(-0.55, 0.2, 16);

    this.rightHeadlight = new SpotLight(0xffe6a3, 0, 35, Math.PI / 6, 0.45, 1.2);
    this.rightHeadlight.position.set(0.55, 0.65, 1.95);
    this.rightHeadlight.target.position.set(0.55, 0.2, 16);

    this.carGroup.add(this.leftHeadlight, this.leftHeadlight.target);
    this.carGroup.add(this.rightHeadlight, this.rightHeadlight.target);
  }

  toggleHeadlights(): void {
    this.areHeadlightsUp = !this.areHeadlightsUp;
    const intensity = this.areHeadlightsUp ? 2.4 : 0;
    if (this.leftHeadlight) this.leftHeadlight.intensity = intensity;
    if (this.rightHeadlight) this.rightHeadlight.intensity = intensity;

    // Subtle audio click for pop-up motor
    this.options.audio.playRadioClick();
  }

  toggleCameraMode(mode: 'chase' | 'overhead' = 'chase'): void {
    this.cameraMode = this.cameraMode === mode ? 'cockpit' : mode;
    this.updateHud();
  }

  setCockpitLook(horizontal: number): void {
    this.lookYaw = Number.isFinite(horizontal) ? -MathUtils.clamp(horizontal, -1, 1) * Math.PI / 4 : 0;
  }

  canReenter(position: { x: number; y: number; z: number }): boolean {
    return !this.isDrivingActive && this.carGroup?.parent === this.options.scene
      && Math.abs(position.y - this.position.y) < 1
      && Math.hypot(position.x - this.position.x, position.z - this.position.z) <= 2.4;
  }

  nextRadioStation(): void {
    this.radioIndex = (this.radioIndex + 1) % RADIO_STATIONS.length;
    this.isRadioOn = true;
    this.options.audio.playRadioClick();
    this.updateHud();
  }

  enterVehicle(role: VehicleRole = 'driver'): void {
    if (this.isDrivingActive) return;
    this.isDrivingActive = true;
    this.seat = role;
    this.speed = 0;
    this.cameraMode = 'cockpit';
    this.lookYaw = 0;
    // The player always takes the seat they used to get in; the barn-find starts
    // out with that single occupant.
    this.setOccupancy([role === 'passenger' ? 'passenger' : 'driver']);

    // Hide cowboy avatar while driving cockpit
    this.options.avatar.root.visible = false;

    // Lift the parked barn-find out of the shed room, then sync its world pose.
    this.liftIntoWorld();
    if (this.carGroup) {
      this.carGroup.updateWorldMatrix(true, false);
      this.position.copy(this.carGroup.position);
      this.carYaw = this.carGroup.rotation.y;
    }

    void this.options.audio.startEngine();
    this.showHud();
  }

  exitVehicle(): void {
    if (!this.isDrivingActive) return;
    this.isDrivingActive = false;
    this.options.audio.stopEngine();
    this.hideHud();
    // A half-played escort must not leave pedestrians frozen in the world.
    this.escort?.abortSequence?.();
    // The car empties: the rear springs back up and the shower stops at once.
    this.setOccupancy([]);
    this.clearOverload();

    // Place cowboy back on ground beside driver door (negative X in car frame)
    const exitX = this.position.x - Math.cos(this.carYaw) * 1.6;
    const exitZ = this.position.z + Math.sin(this.carYaw) * 1.6;
    const groundY = this.options.ground.heightAt(exitX, exitZ, this.position.y) ?? this.position.y;

    this.options.player.position.x = exitX;
    this.options.player.position.y = groundY;
    this.options.player.position.z = exitZ;

    this.options.avatar.setPosition(this.options.player.position);
    this.options.avatar.root.visible = true;

    this.options.onExit?.();
  }

  update(deltaSeconds: number, pressedKeys: Set<string>): void {
    if (!this.isDrivingActive || deltaSeconds <= 0) return;
    const dt = Math.min(deltaSeconds, 0.1);

    // 1. Controls
    const throttle = (pressedKeys.has('w') || pressedKeys.has('arrowup') ? 1 : 0) -
                     (pressedKeys.has('s') || pressedKeys.has('arrowdown') ? 1 : 0);
    const steer = (pressedKeys.has('a') || pressedKeys.has('arrowleft') ? 1 : 0) -
                  (pressedKeys.has('d') || pressedKeys.has('arrowright') ? 1 : 0);
    const handbrake = pressedKeys.has(' ');

    // 2. Acceleration / Deceleration
    if (throttle > 0) {
      this.speed = Math.min(this.maxSpeed, this.speed + 8.5 * dt);
    } else if (throttle < 0) {
      this.speed = Math.max(-5.0, this.speed - 7.0 * dt);
    } else {
      // Natural rolling resistance
      this.speed *= Math.exp(-2.2 * dt);
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
    }

    if (handbrake) {
      this.speed *= Math.exp(-9.0 * dt);
    }

    const previousYaw = this.carYaw;
    // 3. Steering & Turning
    if (Math.abs(this.speed) > 0.1) {
      const turnRate = 1.65 * (steer) * (this.speed > 0 ? 1 : -1);
      this.carYaw += turnRate * dt;
    }

    // 4. Position update
    const forwardX = Math.sin(this.carYaw);
    const forwardZ = Math.cos(this.carYaw);

    const next = { x: this.position.x + forwardX * this.speed * dt,
      y: this.position.y, z: this.position.z + forwardZ * this.speed * dt };
    const support = this.options.ground.heightAt(next.x, next.z, next.y);
    if (support !== undefined) next.y += (support - next.y) * Math.min(1, 14 * dt);
    if (this.motionBlocked(next, previousYaw)) {
      this.carYaw = previousYaw;
      this.speed = 0;
    } else {
      this.position.set(next.x, next.y, next.z);
    }

    // Update 3D mesh. A fully loaded rear bench visibly drops the body onto the
    // rear arches; the camera stays level so the cockpit view does not bob.
    const wantsSag = this.hasOverloadedRearBench ? 1 : 0;
    this.rearSag += (wantsSag - this.rearSag) * Math.min(1, 5.5 * dt);
    if (this.carGroup) {
      this.carGroup.position.set(
        this.position.x,
        this.position.y - this.rearSag * REAR_SAG_DROP,
        this.position.z
      );
      this.carGroup.rotation.y = this.carYaw;
      this.carGroup.rotation.x = -this.rearSag * REAR_SAG_PITCH;
    }
    this.updateOverloadSparks(dt);

    // Sync player position with car
    this.options.player.position.x = this.position.x;
    this.options.player.position.y = this.position.y;
    this.options.player.position.z = this.position.z;

    // 5. Audio RPM calculation
    const rpm = 850 + Math.abs(this.speed / this.maxSpeed) * 4800 + (throttle > 0 ? 600 : 0);
    this.options.audio.setRpm(rpm);

    // 6. Camera Position & Rotation
    this.updateCamera(dt);

    // 7. Discoverable stop invitation (only while parked in front of a building)
    this.updateEscort(dt);
  }

  private motionBlocked(next: VehiclePosition, previousYaw: number): boolean {
    const blocks = this.options.blocksMotion;
    if (!blocks || this.speed === 0) return false;
    // Sweep bumper corners and center over the full frame. The collision
    // sampler already adds a 25 cm margin on either side of each trace.
    const front = Math.sign(this.speed) * 2.13;
    const point = (origin: VehiclePosition, yaw: number, side: number, end: number): VehiclePosition => ({
      x: origin.x + Math.sin(yaw) * end + Math.cos(yaw) * side,
      y: origin.y,
      z: origin.z + Math.cos(yaw) * end - Math.sin(yaw) * side
    });
    for (const end of this.carYaw === previousYaw ? [front] : [front, -front]) {
      for (const side of [-.59, 0, .59]) {
        if (blocks(point(this.position, previousYaw, side, end), point(next, this.carYaw, side, end))) return true;
      }
    }
    return false;
  }

  /**
   * Rear-arch spark shower. Only a fully occupied rear bench pushes the body far
   * enough down that the tyres scrape, and only while the car actually rolls
   * forwards - a parked or reversing car stays quiet.
   */
  private updateOverloadSparks(dt: number): void {
    const emitter = this.sparkEmitter;
    if (!emitter) return;
    const scratching = this.hasOverloadedRearBench && this.speed > SPARK_MIN_SPEED;
    const intensity = scratching
      ? Math.min(1, (this.speed - SPARK_MIN_SPEED) / 3.2 + 0.35)
      : 0;
    emitter.setPose(
      this.position.x,
      this.position.y - this.rearSag * REAR_SAG_DROP,
      this.position.z,
      this.carYaw
    );
    emitter.setIntensity(intensity);
    emitter.update(dt);

    if (!scratching) {
      this.sparkSoundCooldown = 0;
      return;
    }
    this.sparkSoundCooldown -= dt;
    if (this.sparkSoundCooldown > 0) return;
    this.sparkSoundCooldown = SPARK_SOUND_INTERVAL;
    try {
      // Older stubs and tests do not expose the crackle; keep it optional.
      void this.options.audio.playOverloadSparks?.();
    } catch (error) {
      console.error('[MazdaVehicleController] Could not play the spark crackle.', error);
    }
  }

  /** Drops the overload visuals back to stock (used when the car empties). */
  private clearOverload(): void {
    this.rearSag = 0;
    this.sparkSoundCooldown = 0;
    this.sparkEmitter?.setIntensity(0);
    if (this.carGroup) {
      this.carGroup.rotation.x = 0;
      this.carGroup.position.set(this.position.x, this.position.y, this.position.z);
    }
  }

  private updateCamera(_dt: number): void {
    const forwardX = Math.sin(this.carYaw);
    const forwardZ = Math.cos(this.carYaw);
    const rightX = Math.cos(this.carYaw);
    const rightZ = -Math.sin(this.carYaw);

    if (this.cameraMode === 'cockpit') {
      // First person seat view. German LHD: driver on -X, passenger on +X.
      // The eye sits above the dashboard and behind the windscreen so the hood
      // stays visible without filling the whole frame.
      const lateral = this.seat === 'driver' ? 0.34 : -0.34;
      const eyeX = this.position.x - rightX * lateral + forwardX * 0.02;
      const eyeY = this.position.y + 1.1;
      const eyeZ = this.position.z - rightZ * lateral + forwardZ * 0.02;

      this.cockpitCamera.position.set(eyeX, eyeY, eyeZ);

      const lookHeading = this.carYaw + this.lookYaw;
      this.cockpitCamera.lookAt(
        eyeX + Math.sin(lookHeading) * 25,
        eyeY - .24,
        eyeZ + Math.cos(lookHeading) * 25
      );
    } else if (this.cameraMode === 'overhead') {
      this.cockpitCamera.position.set(this.position.x - forwardX * 2.5, this.position.y + 14, this.position.z - forwardZ * 2.5);
      this.cockpitCamera.lookAt(this.position.x, this.position.y, this.position.z);
    } else {
      // Third Person Chase Cam (Behind and slightly above car)
      const chaseX = this.position.x - forwardX * 6.5;
      const chaseY = this.position.y + 3.2;
      const chaseZ = this.position.z - forwardZ * 6.5;

      this.cockpitCamera.position.set(chaseX, chaseY, chaseZ);
      this.cockpitCamera.lookAt(this.position.x, this.position.y + 1.1, this.position.z);
    }

    this.cockpitCamera.updateMatrixWorld();
  }

  /** Drives one escort frame and mirrors the discovered invitation into the HUD. */
  private updateEscort(dt: number): void {
    if (!this.escort) {
      if (this.escortPromptElement) this.escortPromptElement.hidden = true;
      return;
    }
    this.escort.update(dt, {
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      yaw: this.carYaw,
      speed: Math.abs(this.speed)
    });

    if (!this.escortPromptElement) return;
    const prompt = this.escort.prompt;
    if (prompt) {
      this.escortPromptElement.hidden = false;
      this.escortPromptElement.innerHTML = `<strong>[F]</strong> ${prompt.text}`;
    } else {
      this.escortPromptElement.hidden = true;
    }
  }

  /**
   * Starts the discovered stop sequence. Returns false when nothing is offered,
   * so the caller can fall back to leaving the car on the same key press.
   */
  triggerEscortAction(): boolean {
    return this.escort?.trigger() ?? false;
  }

  private showHud(): void {
    if (this.hudElement) return;

    this.hudElement = document.createElement('div');
    this.hudElement.className = 'rdo-mazda-hud';
    this.options.root.append(this.hudElement);

    this.escortPromptElement = document.createElement('div');
    this.escortPromptElement.className = 'rdo-mazda-escort-prompt';
    this.escortPromptElement.hidden = true;
    this.options.root.append(this.escortPromptElement);

    this.updateHud();
  }

  private hideHud(): void {
    this.hudElement?.remove();
    this.hudElement = undefined;
    this.escortPromptElement?.remove();
    this.escortPromptElement = undefined;
  }

  private updateHud(): void {
    if (!this.hudElement) return;
    const station = RADIO_STATIONS[this.radioIndex];
    const kmh = Math.round(Math.abs(this.speed) * 3.6);
    const seats = `${this.seatCount}/${VEHICLE_SEAT_CAPACITY}`;
    const overload = this.hasOverloadedRearBench
      ? '<div class="rdo-mazda-hud__overload">⚠ Rückbank voll · Karosserie schleift</div>'
      : '';

    this.hudElement.innerHTML = `
      <div class="rdo-mazda-hud__speed">${kmh} <small>KM/H</small></div>
      <div class="rdo-mazda-hud__radio">📻 ${station.name} (${station.freq})</div>
      <div class="rdo-mazda-hud__seats">👥 Sitze ${seats}</div>
      ${overload}
      <div class="rdo-mazda-hud__controls">
        <span>[W/S] Gas/Bremse</span>
        <span>[A/D] Lenken</span>
        <span>[H] Hupe</span>
        <span>[R] Scheinwerfer</span>
        <span>[M] Radio</span>
        <span>Maus · umsehen</span>
        <span>[V] ${this.cameraMode === 'cockpit' ? 'Cockpit' : this.cameraMode === 'overhead' ? 'Draufsicht' : 'Verfolger'}</span>
        <span>[F] Aussteigen</span>
      </div>
    `;
  }

  dispose(): void {
    this.exitVehicle();
    this.hideHud();
    this.sparkEmitter?.dispose();
    this.sparkEmitter = undefined;
    if (this.leftHeadlight) this.carGroup?.remove(this.leftHeadlight);
    if (this.rightHeadlight) this.carGroup?.remove(this.rightHeadlight);
  }
}

