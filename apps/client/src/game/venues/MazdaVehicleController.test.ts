// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { Group, Scene, Vector3 } from 'three';
import { MazdaVehicleController, REAR_BENCH_SEATS, VEHICLE_SEAT_CAPACITY, type VehicleControllerOptions } from './MazdaVehicleController';

function createController(scene: Scene, blocksMotion?: VehicleControllerOptions['blocksMotion']) {
  return new MazdaVehicleController({
    scene,
    blocksMotion,
    ground: { heightAt: () => undefined } as never,
    audio: {
      startEngine: vi.fn(async () => undefined),
      stopEngine: vi.fn(),
      setRpm: vi.fn(),
      playRadioClick: vi.fn(),
    } as never,
    player: { position: { x: 0, y: 0, z: 0 } } as never,
    avatar: { root: new Group(), setPosition: vi.fn() } as never,
    root: document.createElement('div'),
  });
}

function createShedScene() {
  const scene = new Scene();

  // Simulate the authored shed room group (position + yaw, as createAuthoredRoom applies).
  const roomInterior = new Group();
  roomInterior.position.set(-297.48, 0, -821.73);
  roomInterior.rotation.y = 0.1745;
  scene.add(roomInterior);

  // The barn-find GLB is placed locally by RoomAppearance inside the room.
  const car = new Group();
  car.position.set(0, 118.67, 0);
  roomInterior.add(car);
  roomInterior.updateWorldMatrix(true, true);

  return { scene, roomInterior, car };
}

describe('MazdaVehicleController car parenting', () => {
  it('keeps the parked barn-find inside the shed room so it hides with the building', () => {
    const { scene, roomInterior, car } = createShedScene();
    const controller = createController(scene);

    controller.setCarMesh(car);

    // Still parked in the room: no world-space floating car when the shed is culled.
    expect(car.parent).toBe(roomInterior);
    // Parked world position matches the shed exactly once, not a stacked room offset.
    const world = car.getWorldPosition(new Vector3());
    expect(world.x).toBeCloseTo(-297.48, 3);
    expect(world.y).toBeCloseTo(118.67, 3);
    expect(world.z).toBeCloseTo(-821.73, 3);
  });

  it('lifts the car into world space with a preserved transform once driving starts', () => {
    const { scene, roomInterior, car } = createShedScene();
    const controller = createController(scene);

    controller.setCarMesh(car);
    expect(car.parent).toBe(roomInterior);

    controller.enterVehicle();

    // Reparented into world space instead of staying under the positioned room.
    expect(car.parent).toBe(scene);
    expect(controller.isDriving).toBe(true);
    // World position/yaw unchanged by the lift: no double-stacked room offset.
    expect(car.position.x).toBeCloseTo(-297.48, 3);
    expect(car.position.y).toBeCloseTo(118.67, 3);
    expect(car.position.z).toBeCloseTo(-821.73, 3);
    expect(car.rotation.y).toBeCloseTo(0.1745, 4);
  });
});

it('stops at a wall before the body reaches it and can back away', () => {
  const scene = new Scene();
  const wall = 4;
  const controller = createController(scene, (from, to) => from.z < wall && to.z >= wall);
  const car = new Group();
  scene.add(car);
  controller.setCarMesh(car);
  controller.enterVehicle();
  for (let frame = 0; frame < 20; frame++) controller.update(.1, new Set(['w']));

  expect(controller.vehiclePose.z).toBeGreaterThan(1);
  expect(controller.vehiclePose.z + 2.13).toBeLessThan(wall);
  expect(controller.vehiclePose.speed).toBe(0);

  const stopped = controller.vehiclePose.z;
  controller.update(.1, new Set(['s']));
  expect(controller.vehiclePose.z).toBeLessThan(stopped);
  controller.dispose();
});

describe('MazdaVehicleController cockpit and discovered stops', () => {
  it('shows the invitation only when the escort service offers one', () => {
    const { scene, car } = createShedScene();
    const root = document.createElement('div');
    const controller = new MazdaVehicleController({
      scene,
      ground: { heightAt: () => undefined } as never,
      audio: {
        startEngine: vi.fn(async () => undefined),
        stopEngine: vi.fn(),
        setRpm: vi.fn(),
        playRadioClick: vi.fn(),
        playHorn: vi.fn(async () => undefined)
      } as never,
      player: { position: { x: 0, y: 0, z: 0 } } as never,
      avatar: { root: new Group(), setPosition: vi.fn() } as never,
      root
    });

    let offered = false;
    const trigger = vi.fn(() => offered);
    controller.setEscort({
      update: vi.fn(),
      trigger,
      get prompt() {
        return offered ? { stopId: 'hotel', text: 'Eine Dame wartet im Schatten …' } : undefined;
      }
    } as never);

    controller.setCarMesh(car);
    controller.enterVehicle();

    const prompt = root.querySelector<HTMLElement>('.rdo-mazda-escort-prompt');
    expect(prompt).not.toBeNull();
    expect(prompt?.hidden).toBe(true);
    expect(controller.triggerEscortAction()).toBe(false);

    offered = true;
    controller.update(0.1, new Set());

    expect(prompt?.hidden).toBe(false);
    expect(prompt?.textContent).toContain('[F]');
    expect(controller.triggerEscortAction()).toBe(true);
    expect(trigger).toHaveBeenCalledTimes(2);
  });

  it('turns toward the pointer and clamps the cockpit view to 45 degrees', () => {
    const { scene, car } = createShedScene();
    const controller = createController(scene);
    controller.setCarMesh(car);
    controller.enterVehicle();
    controller.update(.1, new Set());
    const forward = controller.camera.getWorldDirection(new Vector3());
    const right = new Vector3().crossVectors(forward, controller.camera.up).normalize();
    controller.setCockpitLook(2);
    controller.update(.1, new Set());
    const rightLook = controller.camera.getWorldDirection(new Vector3());
    expect(rightLook.dot(right)).toBeCloseTo(Math.SQRT1_2, 2);
    controller.setCockpitLook(-1);
    controller.update(.1, new Set());
    expect(controller.camera.getWorldDirection(new Vector3()).dot(right)).toBeCloseTo(-Math.SQRT1_2, 2);
    controller.exitVehicle();
    expect(controller.canReenter(controller.vehiclePose)).toBe(true);
    expect(controller.canReenter({ ...controller.vehiclePose, y: controller.vehiclePose.y + 2 })).toBe(false);
  });

  it('keeps the driver seat first-person cockpit by default', () => {
    const { scene, car } = createShedScene();
    const controller = createController(scene);
    controller.setCarMesh(car);
    controller.enterVehicle();

    expect(controller.currentSeat).toBe('driver');
    // Driver eye sits left of the car centre (German LHD), above the dashboard.
    const forward = { x: Math.sin(0.1745), z: Math.cos(0.1745) };
    const right = { x: Math.cos(0.1745), z: -Math.sin(0.1745) };
    controller.update(0.1, new Set());
    expect(controller.camera.position.x).toBeCloseTo(-297.48 - right.x * 0.34 + forward.x * 0.02, 2);
    expect(controller.camera.position.y).toBeCloseTo(118.67 + 1.1, 2);
  });
});

describe('MazdaVehicleController seat occupancy and rear-bench overload', () => {
  it('counts the five places and only overloads with a full rear bench', () => {
    const { scene, car } = createShedScene();
    const controller = createController(scene);
    controller.setCarMesh(car);
    controller.enterVehicle();

    // The player alone in the driver seat.
    expect(controller.seatCount).toBe(1);
    expect(controller.rearOccupancy).toBe(0);
    expect(controller.isOverloaded).toBe(false);

    controller.setOccupancy(['driver', 'passenger', 'back-left', 'back-right']);
    expect(controller.seatCount).toBe(4);
    expect(controller.rearOccupancy).toBe(2);
    expect(controller.isOverloaded).toBe(false);

    // Duplicates cannot fake the missing fifth place.
    controller.setOccupancy(['driver', 'driver', 'passenger', 'back-left', 'back-right']);
    expect(controller.seatCount).toBe(4);
    expect(controller.isOverloaded).toBe(false);

    controller.setOccupancy(['driver', 'passenger', 'back-left', 'back-middle', 'back-right']);
    expect(controller.seatCount).toBe(VEHICLE_SEAT_CAPACITY);
    expect(controller.rearOccupancy).toBe(REAR_BENCH_SEATS);
    expect(controller.isOverloaded).toBe(true);
  });

  it('drops the rear and throws sparks only while a full car rolls forwards', () => {
    const { scene, car } = createShedScene();
    const controller = createController(scene);
    controller.setCarMesh(car);
    controller.enterVehicle();
    controller.setOccupancy(['driver', 'passenger', 'back-left', 'back-middle', 'back-right']);

    // Parked with a full bench: the body sags, but no sparks fly yet.
    for (let tick = 0; tick < 12; tick += 1) controller.update(0.1, new Set());
    expect(car.rotation.x).toBeLessThan(0);
    expect(car.position.y).toBeLessThan(controller.vehiclePose.y);
    expect(controller.overloadState.sparks.emitting).toBe(false);

    // Rolling forwards: the arches start scraping.
    for (let tick = 0; tick < 12; tick += 1) controller.update(0.1, new Set(['w']));
    expect(controller.vehiclePose.speed).toBeGreaterThan(0.9);
    expect(controller.overloadState.sparks.emitting).toBe(true);
    expect(controller.overloadState.sparks.particles).toBeGreaterThan(0);
    expect(controller.overloadState.sparks.intensity).toBeGreaterThan(0);

    // Emptying the car restores the stock stance and stops the shower.
    controller.exitVehicle();
    expect(controller.seatCount).toBe(0);
    expect(controller.isOverloaded).toBe(false);
    expect(car.rotation.x).toBe(0);
    expect(controller.overloadState.sparks.emitting).toBe(false);
  });
});
