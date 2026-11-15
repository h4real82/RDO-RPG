import {
  Camera,
  Group,
  Mesh,
  Scene,
  Vector3
} from 'three';
import { SpecialEntityModels } from './SpecialEntityModels';
import { ChaosParticleSystem } from './ChaosParticleSystem';
import { ChaosAudioEngine } from './ChaosAudioEngine';
import { ChaosHud } from './ChaosHud';
import { ScreenEffects } from '../venues/ScreenEffects';
import { FecesActionType, RoomMessage } from '@rdo-rpg/shared';

export interface ChaosManagerOptions {
  onChaosEvent?: (type: string, message: string) => void;
  colyseusRoom?: any; // Optional Room<WorldState> for real-time multiplayer sync
}

interface GSG9Agent {
  id: string;
  role: 'shield_pointman' | 'assault_mp5' | 'support_flanker';
  group: Group;
  position: Vector3;
  targetPos: Vector3;
  speed: number;
}

/**
 * Lead Client Architecture Controller for RDO-RPG Chaos Ecosystem (V5.0)
 * Manages 3D rendering, particle systems, procedural Web Audio cues,
 * Colyseus state synchronization, and interactive UI overlays.
 */
export class ChaosManager {
  private particleSystem: ChaosParticleSystem;
  private audioEngine: ChaosAudioEngine;
  private hud: ChaosHud;

  // Scene Special Entities
  private gizmoMesh: Group | null = null;
  private gremlinMesh: Group | null = null;
  private alfMesh: Group | null = null;
  private careBearMesh: Group | null = null;
  private waterTroughMesh: Group | null = null;
  private gsg9Squad: GSG9Agent[] = [];

  // Transform & Sequence States
  public gizmoComatose: boolean = true;
  public gizmoCarried: boolean = false;
  private gizmoThrowArc: {
    active: boolean;
    startPos: Vector3;
    targetPos: Vector3;
    progress: number;
    duration: number;
  } | null = null;

  // Gremlin Rampage State
  public gremlinActive: boolean = false;
  private gremlinPos = new Vector3(596, 0, 480);
  private gremlinTarget = new Vector3(596, 0, 480);
  private gremlinTimer = 0;

  // ALF State
  public alfActive: boolean = false;
  private alfPos = new Vector3(230, 0, 320);
  private alfState: 'approaching' | 'feasting' | 'belch_exit' = 'approaching';
  private alfTimer = 0;

  // Care Bear State
  public careBearActive: boolean = false;
  private careBearAngle = 0;

  // Feces Warfare State
  public fecesEquipped: boolean = false;
  private barFecesPos: Vector3 | null = new Vector3(298, 1.05, 345); // Saloon bar counter
  private flyingFeces: {
    mesh: Group;
    velocity: Vector3;
    position: Vector3;
    life: number;
  }[] = [];

  // Saloon Cat Spiral Simulation
  private catCountInSaloon: number = 8;
  private catTimerSeconds: number = 0;
  private cityHygieneLevel: number = 85.0;
  private chaosIndex: number = 15;

  // Colyseus Room
  private room: any | null = null;

  constructor(
    private scene: Scene,
    private root: HTMLElement,
    private camera: Camera,
    private getPlayerPosition: () => Vector3,
    private options: ChaosManagerOptions = {}
  ) {
    this.particleSystem = new ChaosParticleSystem(this.scene);
    this.audioEngine = new ChaosAudioEngine();
    this.room = options.colyseusRoom || null;

    this.hud = new ChaosHud(this.root, {
      onPickUpGizmo: () => this.handleGizmoPickup(),
      onRequestGSG9: () => this.dispatchGSG9Squad(),
      onFecesAction: (action) => this.handleFecesAction(action)
    });

    this.initDefaultWorldEntities();
    this.initColyseusSync();
  }

  /**
   * Spawns default entities in Valentine (Stables, Trough, Saloon)
   */
  private initDefaultWorldEntities(): void {
    // 1. Water Trough & Fence along Main Street / Stables Front (x: 596, z: 480)
    const trough = SpecialEntityModels.createWaterTrough();
    trough.position.set(596, 0, 480);
    this.scene.add(trough);
    this.waterTroughMesh = trough;

    // 2. Comatose Gizmo in Stables alleyway (x: 605, z: 488)
    const gizmo = SpecialEntityModels.createGizmo();
    gizmo.position.set(605, 0, 488);
    gizmo.rotation.z = Math.PI / 2; // lying down in sobriety coma
    gizmo.position.y = 0.22;
    this.scene.add(gizmo);
    this.gizmoMesh = gizmo;
  }

  /**
   * Initializes real-time synchronization with Colyseus room if connected
   */
  private initColyseusSync(): void {
    if (!this.room) return;

    try {
      // 1. Synchronize ServerRunState
      this.room.state.serverRun?.onChange?.(() => {
        const sr = this.room.state.serverRun;
        if (!sr) return;
        this.cityHygieneLevel = sr.cityHygieneLevel ?? this.cityHygieneLevel;
        this.chaosIndex = sr.chaosIndex ?? this.chaosIndex;
        this.catCountInSaloon = sr.activeCatCountInSaloon ?? this.catCountInSaloon;
      });

      // 2. Synchronize Special Entities Map
      this.room.state.specialEntities?.onAdd?.((entity: any) => {
        this.onServerSpecialEntitySpawn(entity);
      });

      this.room.state.specialEntities?.onRemove?.((entity: any) => {
        this.onServerSpecialEntityDespawn(entity);
      });
    } catch (err) {
      console.warn('[ChaosManager] Colyseus sync binding deferred:', err);
    }
  }

  private onServerSpecialEntitySpawn(entity: any): void {
    if (entity.entityType === 'gremlin' && !this.gremlinActive) {
      this.spawnGremlinMesh(new Vector3(entity.x, entity.y, entity.z));
    } else if (entity.entityType === 'alf' && !this.alfActive) {
      this.spawnAlfMesh(new Vector3(entity.x, entity.y, entity.z));
    } else if (entity.entityType === 'care_bear' && !this.careBearActive) {
      this.spawnCareBearMesh(new Vector3(entity.x, entity.y, entity.z));
    }
  }

  private onServerSpecialEntityDespawn(entity: any): void {
    if (entity.entityType === 'gremlin' && this.gremlinMesh) {
      this.scene.remove(this.gremlinMesh);
      this.gremlinMesh = null;
      this.gremlinActive = false;
    }
  }

  /**
   * Handles user interaction key [F] when near Gizmo, Trough, or Feces
   */
  public handleInteraction(): boolean {
    const playerPos = this.getPlayerPosition();

    // 1. Pick up comatose Gizmo
    if (this.gizmoMesh && this.gizmoComatose && !this.gizmoCarried) {
      const dist = playerPos.distanceTo(this.gizmoMesh.position);
      if (dist <= 3.5) {
        this.handleGizmoPickup();
        return true;
      }
    }

    // 2. Throw Gizmo into Water Trough
    if (this.gizmoCarried && this.waterTroughMesh) {
      const dist = playerPos.distanceTo(this.waterTroughMesh.position);
      if (dist <= 6.5) {
        this.triggerGizmoThrowSequence();
        return true;
      }
    }

    // 3. Feces interaction
    if (this.barFecesPos && !this.fecesEquipped) {
      const dist = playerPos.distanceTo(this.barFecesPos);
      if (dist <= 3.0) {
        this.handleFecesAction('pickup');
        return true;
      }
    } else if (this.fecesEquipped) {
      this.handleFecesAction('dunk_face');
      return true;
    }

    return false;
  }

  /**
   * Gizmo Pickup Action: Attach Gizmo to player arm/chest in cuddle state
   */
  public handleGizmoPickup(): void {
    if (!this.gizmoMesh || !this.gizmoComatose) return;

    this.gizmoComatose = false;
    this.gizmoCarried = true;
    this.gizmoMesh.rotation.z = 0; // Stand upright
    this.options.onChaosEvent?.('gizmo_pickup', 'Gizmo auf den Arm genommen! ("Mache ihn zum Monster!")');

    if (this.room) {
      try {
        this.room.send(RoomMessage.GIZMO_PICKUP, { gizmoId: 'entity_gizmo' });
      } catch (err) {
        console.error('[ChaosManager] Send GIZMO_PICKUP error:', err);
      }
    }
  }

  /**
   * Water Trough Animation Sequence ("YEEEHA!" + Parabolic Throw + Detonation)
   */
  public triggerGizmoThrowSequence(): void {
    if (!this.gizmoMesh || !this.gizmoCarried || !this.waterTroughMesh) return;

    this.gizmoCarried = false;
    const playerPos = this.getPlayerPosition();
    const troughPos = this.waterTroughMesh.position.clone().add(new Vector3(0, 0.6, 0));

    // 1. Synchronized "YEEEHA!" Vocal Audio
    this.audioEngine.playYeeha();
    this.options.onChaosEvent?.('trough_throw', 'YEEEHA! Gizmo wird in den Wassertrog geschleudert!');

    // 2. Setup parabolic trajectory
    this.gizmoThrowArc = {
      active: true,
      startPos: playerPos.clone().add(new Vector3(0, 1.2, 0)),
      targetPos: troughPos,
      progress: 0,
      duration: 0.85
    };

    if (this.room) {
      try {
        this.room.send(RoomMessage.GIZMO_THROW_TROUGH, {
          gizmoId: 'entity_gizmo',
          troughCoords: { x: troughPos.x, y: troughPos.y, z: troughPos.z }
        });
      } catch (err) {
        console.error('[ChaosManager] Send GIZMO_THROW_TROUGH error:', err);
      }
    }
  }

  /**
   * Water Trough Impact: Detonation, Shockwave, Wood Shards, Stun, and Gremlin Spawn
   */
  private onGizmoImpactTrough(): void {
    if (!this.waterTroughMesh) return;

    const troughPos = this.waterTroughMesh.position.clone();

    // 1. Remove Gizmo mesh
    if (this.gizmoMesh) {
      this.scene.remove(this.gizmoMesh);
      this.gizmoMesh = null;
    }

    // 2. Detonation Audio (Sub-bass explosion + wood snap)
    this.audioEngine.playTroughExplosion();

    // 3. Concussion Tinnitus Sine Tone (4.2 kHz)
    this.audioEngine.playTinnitusStun(4000);

    // 4. Three.js Particle System (Water splash fountain, wood shards, toxic vapor, shockwave ring)
    this.particleSystem.triggerTroughExplosion(troughPos);

    // 5. Screen Camera Shake & Stun Blurs
    ScreenEffects.applyScreenShake(1000);
    ScreenEffects.applyStunEffect(4000);

    // 6. Break water trough fence
    const fence = this.waterTroughMesh.getObjectByName('fence_behind_trough');
    if (fence) fence.visible = false;

    // 7. Spawn Gremlin in Rampage Mode!
    this.spawnGremlinMesh(troughPos.clone().add(new Vector3(0, 0.4, 0)));
    this.chaosIndex = Math.min(100, this.chaosIndex + 35);

    this.options.onChaosEvent?.(
      'gremlin_spawn',
      '💥 DETONATION! Wassertrog zerfetzt! Ein GREMLIN bricht mit 125% Aggression hervor!'
    );
  }

  private spawnGremlinMesh(pos: Vector3): void {
    if (this.gremlinMesh) return;

    const gremlin = SpecialEntityModels.createGremlin();
    gremlin.position.copy(pos);
    this.scene.add(gremlin);
    this.gremlinMesh = gremlin;
    this.gremlinActive = true;
    this.gremlinPos.copy(pos);
    this.gremlinTarget.copy(pos);
  }

  /**
   * Spawns Gordon Shumway (ALF) in Saloon Alleyway
   */
  public spawnAlfMesh(pos: Vector3 = new Vector3(230, 0, 320)): void {
    if (this.alfMesh) return;

    const alf = SpecialEntityModels.createAlf();
    alf.position.copy(pos);
    this.scene.add(alf);
    this.alfMesh = alf;
    this.alfActive = true;
    this.alfPos.copy(pos);
    this.alfState = 'approaching';

    // Spatial Trash Can Rattle Audio Cue in Back Alley
    this.audioEngine.playTrashCanRattle();
    this.options.onChaosEvent?.('alf_spawn', '🦝 Mülltonne scheppert in der Hintergasse! Gordon Shumway stürmt den Saloon!');
  }

  /**
   * Spawns "Fuck You Care Bear" on Saloon Roof
   */
  public spawnCareBearMesh(pos: Vector3 = new Vector3(305, 7.8, 335)): void {
    if (this.careBearMesh) return;

    const careBear = SpecialEntityModels.createCareBear();
    careBear.position.copy(pos);
    this.scene.add(careBear);
    this.careBearMesh = careBear;
    this.careBearActive = true;

    this.hud.setCareBearActive(true);
    ScreenEffects.applyScreenShake(800);
    this.options.onChaosEvent?.('care_bear_spawn', '🖕 Fuck You Care Bear entfesselt seinen Stinkefinger-Neonstrahl!');
  }

  /**
   * Dispatches the 3-man GSG9 Tactical Squad from Northern Town Edge (x: 580, z: 50)
   */
  public dispatchGSG9Squad(): void {
    if (this.gsg9Squad.length > 0) return;

    this.audioEngine.playGSG9RadioAlert();

    const spawnBase = new Vector3(580, 0, 50);
    const roles: ('shield_pointman' | 'assault_mp5' | 'support_flanker')[] = [
      'shield_pointman',
      'assault_mp5',
      'support_flanker'
    ];

    for (let i = 0; i < 3; i++) {
      const role = roles[i];
      const opMesh = SpecialEntityModels.createGSG9Operative(role);
      const spawnPos = spawnBase.clone().add(new Vector3((i - 1) * 3.5, 0, i * 2.0));
      opMesh.position.copy(spawnPos);
      this.scene.add(opMesh);

      this.gsg9Squad.push({
        id: `gsg9_op_${i + 1}`,
        role,
        group: opMesh,
        position: spawnPos,
        targetPos: spawnPos.clone(),
        speed: 5.5
      });
    }

    this.options.onChaosEvent?.(
      'gsg9_dispatch',
      '📱🚨 GSG9 Tactical Team über Smartphone alarmiert! 3 Operative rücken über die Nordstraße vor!'
    );

    if (this.room) {
      try {
        this.room.send(RoomMessage.REPORT_GREMLIN_GSG9, { gremlinId: 'entity_gremlin' });
      } catch (err) {
        console.error('[ChaosManager] Send REPORT_GREMLIN_GSG9 error:', err);
      }
    }
  }

  /**
   * Feces Warfare Handling
   */
  public handleFecesAction(action: 'pickup' | 'throw' | 'dunk_face'): void {
    if (action === 'pickup') {
      this.fecesEquipped = true;
      this.barFecesPos = null;
      this.audioEngine.playFecesSquelch();
      this.options.onChaosEvent?.('feces_pickup', '💩 Kot aufgenommen! [L-Klick] Werfen oder [F] Gesicht eintunken.');
    } else if (action === 'throw') {
      if (!this.fecesEquipped) return;
      this.fecesEquipped = false;
      this.audioEngine.playFecesSquelch();

      const playerPos = this.getPlayerPosition();
      const throwOrigin = playerPos.clone().add(new Vector3(0, 1.2, 0));
      const forwardDir = new Vector3(0, 0.4, 1.0).normalize();

      // Create brown projectile
      const fecesGeom = SpecialEntityModels.createWaterTrough(); // placeholder group
      const pGroup = new Group();
      pGroup.position.copy(throwOrigin);

      this.flyingFeces.push({
        mesh: pGroup,
        velocity: forwardDir.multiplyScalar(14.0),
        position: throwOrigin,
        life: 0
      });

      this.options.onChaosEvent?.('feces_throw', '💩🎯 Kot fliegt quer durch den Saloon!');
    } else if (action === 'dunk_face') {
      if (!this.fecesEquipped) return;
      this.fecesEquipped = false;
      this.audioEngine.playFecesSquelch();
      ScreenEffects.applyFecesBlindingEffect(3000);
      this.particleSystem.triggerFecesSplatter(this.getPlayerPosition());
      this.options.onChaosEvent?.('feces_dunk', '🤢💥 Gesicht mit voller Wucht in den Kot gedrückt!');
    }

    if (this.room) {
      try {
        this.room.send(RoomMessage.FECES_ACTION, {
          action: action as FecesActionType,
          actorSessionId: this.room.sessionId || 'local'
        });
      } catch (err) {
        console.error('[ChaosManager] Send FECES_ACTION error:', err);
      }
    }
  }

  /**
   * Main Frame Simulation & Animation Update
   */
  public update(deltaSeconds: number, now: number): void {
    const dt = Math.min(deltaSeconds, 0.5);
    const playerPos = this.getPlayerPosition();

    // 1. Update Particles
    this.particleSystem.update(dt);

    // 2. Update Gizmo Carried Position
    if (this.gizmoCarried && this.gizmoMesh) {
      // Attach to player right side
      this.gizmoMesh.position.set(playerPos.x + 0.35, playerPos.y + 0.75, playerPos.z + 0.25);
      this.gizmoMesh.rotation.y = Math.sin(now * 0.003) * 0.3;
    }

    // 3. Update Gizmo Throw Parabola
    if (this.gizmoThrowArc && this.gizmoThrowArc.active && this.gizmoMesh) {
      this.gizmoThrowArc.progress += dt / this.gizmoThrowArc.duration;
      const t = Math.min(1.0, this.gizmoThrowArc.progress);

      // Linear X/Z interpolation
      const currentX = this.gizmoThrowArc.startPos.x + (this.gizmoThrowArc.targetPos.x - this.gizmoThrowArc.startPos.x) * t;
      const currentZ = this.gizmoThrowArc.startPos.z + (this.gizmoThrowArc.targetPos.z - this.gizmoThrowArc.startPos.z) * t;

      // Parabolic Y arc (height peak 3.5m)
      const arcHeight = Math.sin(t * Math.PI) * 3.5;
      const currentY = this.gizmoThrowArc.startPos.y + (this.gizmoThrowArc.targetPos.y - this.gizmoThrowArc.startPos.y) * t + arcHeight;

      this.gizmoMesh.position.set(currentX, currentY, currentZ);
      this.gizmoMesh.rotation.x += dt * 8.0; // tumble in air

      if (t >= 1.0) {
        this.gizmoThrowArc.active = false;
        this.gizmoThrowArc = null;
        this.onGizmoImpactTrough();
      }
    }

    // 4. Update Gremlin Frantic Rampage
    if (this.gremlinActive && this.gremlinMesh) {
      this.gremlinTimer += dt;
      if (this.gremlinTimer >= 1.2) {
        this.gremlinTimer = 0;
        // Pick new random street target around town
        this.gremlinTarget.set(
          596 + (Math.random() - 0.5) * 35,
          0,
          480 + (Math.random() - 0.5) * 45
        );
      }

      // Fast frantic zigzag movement (9.5 m/s)
      const dir = this.gremlinTarget.clone().sub(this.gremlinPos);
      const dist = dir.length();
      if (dist > 0.5) {
        dir.normalize();
        this.gremlinPos.addScaledVector(dir, 9.5 * dt);
        this.gremlinMesh.position.copy(this.gremlinPos);
        this.gremlinMesh.rotation.y = Math.atan2(dir.x, dir.z);
        // Frantic head twitching
        const head = this.gremlinMesh.getObjectByName('gremlin_head');
        if (head) head.rotation.y = Math.sin(now * 0.02) * 0.4;

        // Blood trail
        if (Math.random() < 0.25) {
          this.particleSystem.addBloodTrail(this.gremlinPos);
        }
      }
    }

    // 5. Update ALF Feasting Sequence
    if (this.alfActive && this.alfMesh) {
      this.alfTimer += dt;
      if (this.alfState === 'approaching') {
        const targetSaloonCenter = new Vector3(300, 0, 340);
        const dir = targetSaloonCenter.clone().sub(this.alfPos);
        if (dir.length() > 1.2) {
          dir.normalize();
          this.alfPos.addScaledVector(dir, 6.8 * dt);
          this.alfMesh.position.copy(this.alfPos);
          this.alfMesh.rotation.y = Math.atan2(dir.x, dir.z);
        } else {
          this.alfState = 'feasting';
          this.alfTimer = 0;
          this.audioEngine.playCatDevourCrunch();
        }
      } else if (this.alfState === 'feasting') {
        if (this.alfTimer >= 3.5) {
          this.alfState = 'belch_exit';
          this.audioEngine.playBelch();
          this.catCountInSaloon = Math.max(2, this.catCountInSaloon - 8);
          this.options.onChaosEvent?.('alf_belch', '🦝 ALF rülpst zufrieden: „Null Problemo, Leute! Die Vorspeise hat gemundet!“');
        }
      }
    }

    // 6. Update Care Bear Middle Finger Beam Rotation
    if (this.careBearActive && this.careBearMesh) {
      this.careBearAngle += dt * 0.8;
      const beam = this.careBearMesh.getObjectByName('middle_finger_beam');
      if (beam) {
        beam.rotation.y = Math.sin(this.careBearAngle) * 0.7;
        const beamMat = (beam as Mesh).material as any;
        if (beamMat) {
          beamMat.opacity = 0.35 + Math.sin(now * 0.008) * 0.2;
        }
      }
    }

    // 7. Update GSG9 Tactical Squad Advancement
    if (this.gsg9Squad.length > 0) {
      const gremlinTarget = this.gremlinActive ? this.gremlinPos : new Vector3(596, 0, 480);

      for (let i = 0; i < this.gsg9Squad.length; i++) {
        const op = this.gsg9Squad[i];
        // Bounding overwatch offset
        const target = gremlinTarget.clone().add(new Vector3((i - 1) * 4.0, 0, -6.0 - i * 2.5));
        const diff = target.clone().sub(op.position);
        if (diff.length() > 1.0) {
          diff.normalize();
          op.position.addScaledVector(diff, op.speed * dt);
          op.group.position.copy(op.position);
          op.group.rotation.y = Math.atan2(diff.x, diff.z);
        }
      }

      this.hud.updateTacticalSquadMarkers(
        this.gsg9Squad.map((op) => ({ id: op.id, role: op.role, position: op.position })),
        this.camera
      );
    }

    // 8. Update Flying Feces Projectiles
    for (let i = this.flyingFeces.length - 1; i >= 0; i--) {
      const f = this.flyingFeces[i];
      f.life += dt;
      f.velocity.y -= 15.0 * dt; // gravity
      f.position.addScaledVector(f.velocity, dt);

      if (f.position.y <= 0.1 || f.life >= 1.5) {
        this.particleSystem.triggerFecesSplatter(f.position);
        this.audioEngine.playFecesSquelch();
        this.flyingFeces.splice(i, 1);
      }
    }

    // 9. Update Cat Spiral Counter in Saloon
    const isNearSaloon = Math.hypot(playerPos.x - 300, playerPos.z - 340) < 35.0;
    if (this.catCountInSaloon >= 16) {
      this.catTimerSeconds += dt;
      if (this.catTimerSeconds >= 300 && !this.alfActive) {
        this.spawnAlfMesh();
      }
    } else {
      this.catTimerSeconds = Math.max(0, this.catTimerSeconds - dt * 0.5);
    }
    this.hud.updateCatSpiral(this.catCountInSaloon, this.catTimerSeconds, isNearSaloon);

    // 10. Update 3D projected prompts
    this.hud.updateGizmoPrompt(
      this.gizmoMesh ? this.gizmoMesh.position : null,
      playerPos,
      this.camera,
      this.gizmoComatose
    );

    this.hud.updateFecesPrompt(this.barFecesPos, playerPos, this.camera, this.fecesEquipped);
  }

  public openSmartphone(): void {
    this.hud.openSmartphoneDispatch(this.gremlinActive);
  }

  public closeSmartphone(): void {
    this.hud.closeSmartphoneDispatch();
  }

  public get isPhoneOpen(): boolean {
    return this.hud.isPhoneOpen;
  }

  public getChaosStats(): { chaosIndex: number; hygiene: number } {
    return {
      chaosIndex: this.chaosIndex,
      hygiene: this.cityHygieneLevel
    };
  }

  public dispose(): void {
    this.particleSystem.dispose();
    this.audioEngine.dispose();
    this.hud.dispose();

    if (this.gizmoMesh) this.scene.remove(this.gizmoMesh);
    if (this.gremlinMesh) this.scene.remove(this.gremlinMesh);
    if (this.alfMesh) this.scene.remove(this.alfMesh);
    if (this.careBearMesh) this.scene.remove(this.careBearMesh);
    if (this.waterTroughMesh) this.scene.remove(this.waterTroughMesh);

    for (const op of this.gsg9Squad) {
      this.scene.remove(op.group);
    }
    this.gsg9Squad = [];
  }
}
