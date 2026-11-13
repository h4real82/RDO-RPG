import { describe, expect, it, vi } from 'vitest';
import { Group, Scene } from 'three';
import {
  PARKED_SPEED,
  REVEAL_DELAY,
  SEAT_OFFSETS,
  VehicleEscortService,
  type EscortStopDefinition,
  type PedestrianActor
} from './VehicleEscortService';

function stubPedestrian(): PedestrianActor & { poses: string[]; disposed: boolean } {
  const root = new Group();
  return {
    root,
    poses: [],
    disposed: false,
    setLocomotion: vi.fn(),
    setPose(pose) {
      this.poses.push(pose);
    },
    update: vi.fn(),
    dispose() {
      this.disposed = true;
      root.removeFromParent();
    }
  };
}

const stop: EscortStopDefinition = {
  id: 'hotel',
  invite: 'Eine Dame wartet im Schatten …',
  stop: { x: 0, y: 0, z: 0 },
  radius: 6,
  exit: { x: 0, y: 0, z: 12 },
  curb: { x: 0, y: 0, z: 4 },
  honks: 2,
  privateDurationMs: 1000,
  guests: [{ name: 'Hotel-Gast', seat: 'passenger' }]
};

function setup() {
  const scene = new Scene();
  const car = new Group();
  scene.add(car);
  const pedestrian = stubPedestrian();
  const onCensor = vi.fn(async () => undefined);
  const onHonk = vi.fn(async () => undefined);
  const onCompleted = vi.fn();
  const onSeatsChanged = vi.fn();
  const service = new VehicleEscortService({
    scene,
    ground: { heightAt: () => 0 },
    stops: [stop],
    getCar: () => car,
    onCensor,
    onHonk,
    onCompleted,
    onSeatsChanged,
    createPedestrian: () => pedestrian
  });
  return { scene, car, pedestrian, onCensor, onHonk, onCompleted, onSeatsChanged, service };
}

const parked = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };

/** The service clamps a single frame to 100 ms, so long waits must be pumped. */
function pump(service: VehicleEscortService, seconds: number, car = parked): void {
  const steps = Math.max(1, Math.round(seconds / 0.1));
  for (let step = 0; step < steps; step += 1) service.update(0.1, car);
}

describe('VehicleEscortService discoverability', () => {
  it('keeps the stop secret until the car stands still inside the radius', () => {
    const { service } = setup();

    pump(service, 1, { ...parked, speed: 3 });
    expect(service.prompt).toBeUndefined();

    pump(service, 1, { ...parked, z: 20 });
    expect(service.prompt).toBeUndefined();

    pump(service, REVEAL_DELAY * 0.6);
    expect(service.prompt).toBeUndefined();

    pump(service, REVEAL_DELAY, { ...parked, speed: PARKED_SPEED });
    expect(service.prompt).toEqual({ stopId: 'hotel', text: stop.invite });
  });

  it('hides the invitation again as soon as the car rolls on', () => {
    const { service } = setup();
    pump(service, 1);
    expect(service.prompt).toBeDefined();

    pump(service, 0.3, { ...parked, speed: 2.5 });
    expect(service.prompt).toBeUndefined();
  });

  it('refuses to start when nothing is offered', () => {
    const { service } = setup();
    expect(service.trigger()).toBe(false);
    pump(service, 1, { ...parked, speed: 4 });
    expect(service.trigger()).toBe(false);
  });
});

describe('VehicleEscortService sequence', () => {
  it('walks the ladies in, seats them, then starts the privacy filter', async () => {
    const { service, scene, pedestrian, onCensor, onHonk } = setup();
    pump(service, 1);
    expect(service.trigger()).toBe(true);
    expect(onHonk).toHaveBeenCalledTimes(stop.honks);
    expect(service.phaseState).toBe('walking-in');
    expect(service.pedestrianCount).toBe(1);

    // Nobody is seated and nothing is censored while they are still walking.
    expect(onCensor).not.toHaveBeenCalled();
    expect(pedestrian.root.parent).toBe(scene);
    expect(pedestrian.poses).toContain('walk');

    for (let step = 0; step < 400 && service.phaseState === 'walking-in'; step += 1) {
      service.update(0.1, parked);
    }

    expect(service.phaseState).toBe('private');
    expect(pedestrian.root.parent).toBe(scene);
    // Seated on the passenger side, slightly behind the car centre.
    expect(pedestrian.root.position.x).toBeCloseTo(0.38, 3);
    expect(pedestrian.root.position.z).toBeCloseTo(-0.15, 3);
    expect(pedestrian.poses).toContain('sit');
    // The filter starts only after boarding, never before.
    expect(onCensor).toHaveBeenCalledWith(stop.privateDurationMs);
  });

  it('lets them step out and walk back before re-arming the stop', async () => {
    const { service, scene, pedestrian, onCompleted } = setup();
    pump(service, 1);
    service.trigger();
    for (let step = 0; step < 400 && service.phaseState === 'walking-in'; step += 1) service.update(0.1, parked);
    expect(service.phaseState).toBe('private');

    for (let step = 0; step < 60 && service.phaseState === 'private'; step += 1) service.update(0.1, parked);
    expect(service.phaseState).toBe('walking-out');
    expect(pedestrian.root.parent).toBe(scene);
    expect(pedestrian.root.position.x).toBeCloseTo(0, 3);

    for (let step = 0; step < 600 && service.phaseState === 'walking-out'; step += 1) service.update(0.1, parked);
    expect(service.phaseState).toBe('idle');
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(pedestrian.disposed).toBe(true);

    // Still parked in front of the same door: nothing is offered again.
    pump(service, 2);
    expect(service.prompt).toBeUndefined();

    // Leaving and coming back re-arms it.
    pump(service, 0.1, { ...parked, z: 40 });
    pump(service, 1);
    expect(service.prompt).toBeDefined();
  });

  it('cancels a running sequence when the player leaves the car', () => {
    const { service, pedestrian } = setup();
    pump(service, 1);
    expect(service.trigger()).toBe(true);
    pump(service, 0.3);
    expect(service.phaseState).toBe('walking-in');

    service.abortSequence();

    expect(service.phaseState).toBe('idle');
    expect(service.pedestrianCount).toBe(0);
    expect(pedestrian.disposed).toBe(true);
  });

  it('aborts cleanly when the car drives off mid-sequence', async () => {
    const { service, pedestrian, onCensor } = setup();
    pump(service, 1);
    service.trigger();
    pump(service, 0.1, { ...parked, z: 20 });

    expect(service.phaseState).toBe('idle');
    expect(service.pedestrianCount).toBe(0);
    expect(pedestrian.disposed).toBe(true);
    expect(onCensor).not.toHaveBeenCalled();
  });
});

describe('VehicleEscortService seating report', () => {
  it('reports the guests that sit down and clears them when they step out', () => {
    const { service, onSeatsChanged } = setup();
    pump(service, 1);
    service.trigger();

    for (let step = 0; step < 400 && service.phaseState === 'walking-in'; step += 1) service.update(0.1, parked);
    expect(service.phaseState).toBe('private');
    expect(onSeatsChanged).toHaveBeenLastCalledWith([stop.guests[0]]);

    for (let step = 0; step < 60 && service.phaseState === 'private'; step += 1) service.update(0.1, parked);
    expect(service.phaseState).toBe('walking-out');
    expect(onSeatsChanged).toHaveBeenLastCalledWith([]);
  });

  it('provides one offset for every place of the five-seat cabin', () => {
    expect(Object.keys(SEAT_OFFSETS).sort()).toEqual(['back-left', 'back-middle', 'back-right', 'passenger']);
    expect(SEAT_OFFSETS['back-middle'].x).toBe(0);
    expect(SEAT_OFFSETS['back-left'].x).toBeLessThan(SEAT_OFFSETS['back-middle'].x);
    expect(SEAT_OFFSETS['back-right'].x).toBeGreaterThan(SEAT_OFFSETS['back-middle'].x);
  });
});
