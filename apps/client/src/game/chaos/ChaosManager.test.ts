// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { ChaosManager } from './ChaosManager';

describe('ChaosManager Client Architecture (V5.0)', () => {
  let scene: Scene;
  let root: HTMLElement;
  let camera: PerspectiveCamera;
  let playerPos: Vector3;
  let manager: ChaosManager;
  let chaosEvents: { type: string; message: string }[];

  beforeEach(() => {
    scene = new Scene();
    root = document.createElement('div');
    document.body.appendChild(root);
    camera = new PerspectiveCamera(60, 1, 0.1, 1000);
    playerPos = new Vector3(605, 0, 488); // right next to Gizmo in stables
    chaosEvents = [];

    manager = new ChaosManager(
      scene,
      root,
      camera,
      () => playerPos,
      {
        onChaosEvent: (type, message) => chaosEvents.push({ type, message })
      }
    );
  });

  afterEach(() => {
    manager.dispose();
    root.remove();
    vi.restoreAllMocks();
  });

  it('initializes default world entities with comatose Gizmo and water trough', () => {
    expect(manager.gizmoComatose).toBe(true);
    expect(manager.gizmoCarried).toBe(false);
    expect(manager.gremlinActive).toBe(false);
    expect(scene.getObjectByName('horse_water_trough')).toBeDefined();
    expect(scene.getObjectByName('gizmo_root')).toBeDefined();
  });

  it('handles Gizmo pickup when player is within proximity in stables', () => {
    // Player is next to Gizmo
    const handled = manager.handleInteraction();
    expect(handled).toBe(true);
    expect(manager.gizmoComatose).toBe(false);
    expect(manager.gizmoCarried).toBe(true);
    expect(chaosEvents.some((e) => e.type === 'gizmo_pickup')).toBe(true);
  });

  it('triggers the parabolic throw sequence and chemical detonation into water trough', () => {
    // 1. Pick up Gizmo
    manager.handleGizmoPickup();
    expect(manager.gizmoCarried).toBe(true);

    // 2. Move player to water trough (596, 0, 480)
    playerPos.set(597, 0, 481);

    // 3. Trigger throw into trough
    const handled = manager.handleInteraction();
    expect(handled).toBe(true);
    expect(manager.gizmoCarried).toBe(false);
    expect(chaosEvents.some((e) => e.type === 'trough_throw')).toBe(true);

    // 4. Advance time across throw duration (0.9s)
    for (let i = 0; i < 10; i++) {
      manager.update(0.1, 100 * i);
    }

    // 5. Gremlin should now be spawned and active
    expect(manager.gremlinActive).toBe(true);
    expect(scene.getObjectByName('gremlin_root')).toBeDefined();
    expect(chaosEvents.some((e) => e.type === 'gremlin_spawn')).toBe(true);
  });

  it('dispatches the 3-man GSG9 Tactical Squad with shield pointman and MP5s', () => {
    manager.dispatchGSG9Squad();

    const shieldPointman = scene.getObjectByName('gsg9_operative_shield_pointman');
    const assault1 = scene.getObjectByName('gsg9_operative_assault_mp5');
    const assault2 = scene.getObjectByName('gsg9_operative_support_flanker');

    expect(shieldPointman).toBeDefined();
    expect(assault1).toBeDefined();
    expect(assault2).toBeDefined();
    expect(chaosEvents.some((e) => e.type === 'gsg9_dispatch')).toBe(true);
  });

  it('handles Gordon Shumway (ALF) arrival and cat feast sequence', () => {
    manager.spawnAlfMesh();
    expect(manager.alfActive).toBe(true);
    expect(scene.getObjectByName('alf_root')).toBeDefined();
    expect(chaosEvents.some((e) => e.type === 'alf_spawn')).toBe(true);

    // Advance time for approach (travel 72m at 6.8m/s) and feast (3.5s)
    for (let i = 0; i < 160; i++) {
      manager.update(0.1, 100 * i);
    }
    expect(chaosEvents.some((e) => e.type === 'alf_belch')).toBe(true);
  });

  it('handles "Fuck You Care Bear" middle finger neon beam activation', () => {
    manager.spawnCareBearMesh();
    expect(manager.careBearActive).toBe(true);
    const beam = scene.getObjectByName('middle_finger_beam');
    expect(beam).toBeDefined();
    expect(chaosEvents.some((e) => e.type === 'care_bear_spawn')).toBe(true);
  });

  it('handles feces warfare mechanics: pickup, throw, and face dunking', () => {
    // 1. Pick up feces from bar counter
    playerPos.set(298, 1.05, 345);
    manager.handleFecesAction('pickup');
    expect(manager.fecesEquipped).toBe(true);
    expect(chaosEvents.some((e) => e.type === 'feces_pickup')).toBe(true);

    // 2. Dunk face
    manager.handleFecesAction('dunk_face');
    expect(manager.fecesEquipped).toBe(false);
    expect(chaosEvents.some((e) => e.type === 'feces_dunk')).toBe(true);
  });
});
