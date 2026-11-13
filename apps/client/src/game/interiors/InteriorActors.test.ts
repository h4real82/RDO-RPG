import { describe, expect, it, vi } from 'vitest';
import { Group, Vector3 } from 'three';
import { InteriorActors } from './InteriorActors';
import { InteriorVisitorMotion } from './InteriorVisitorMotion';
import { SmartMeshPose } from './SmartMeshPose';
import { SaloonService } from './SaloonService';
import { BUILDINGS } from '../buildings/BuildingRegistry';

describe('InteriorActors', () => {
  it('registers and updates seated actor breathing and proximity turn', () => {
    const actors = new InteriorActors();
    const interior = new Group();
    interior.visible = true;

    const wrapper = new Group();
    wrapper.name = 'original-lobby-armchair';
    wrapper.userData.sourceAsset = 'interiors/hotel/hotel-lobby-woman.glb';
    wrapper.position.set(-327.4, 117.1, -764.5);
    wrapper.rotation.y = 0.35;

    const inner = new Group();
    inner.position.set(0, 0, 0);
    wrapper.add(inner);
    interior.add(wrapper);

    // Initial update far away (distance ~ 20m)
    actors.update(interior, { x: -300, y: 117.1, z: -764.5 }, 0.016, 1000);

    expect(actors.getActorState(wrapper)).toBe('seated');
    expect(inner.position.y).not.toBe(0); // breathing applied

    // Player approaches within interaction distance (2m)
    actors.update(interior, { x: -326.0, y: 117.1, z: -764.5 }, 0.5, 2000);
    expect(actors.getActorState(wrapper)).toBe('idle_greeting');
    expect(inner.rotation.y).not.toBe(0); // turned toward player

    // Player walks away (> 4m)
    actors.update(interior, { x: -340.0, y: 117.1, z: -764.5 }, 1.0, 3000);
    expect(actors.getActorState(wrapper)).toBe('seated');

    actors.dispose();
  });

  it('handles empty or hidden interior defensively', () => {
    const actors = new InteriorActors();
    const interior = new Group();
    interior.visible = false;

    expect(() => {
      actors.update(interior, { x: 0, y: 0, z: 0 }, 0.016, 1000);
    }).not.toThrow();

    expect(() => {
      // @ts-expect-error test null defense
      actors.update(null, null, 0.016, 1000);
    }).not.toThrow();
  });

  it('greets once when the bartender notices an approaching player', () => {
    const actors = new InteriorActors();
    const room = new Group(), actor = new Group(), model = new Group();
    actor.name = 'original-bartender-npc';
    actor.userData.sourceAsset = 'interiors/npcs/female-character-idle.glb';
    actor.add(model);
    room.add(actor);
    const far = { x: 5, y: 0, z: 0 }, near = { x: 2, y: 0, z: 0 };
    actors.update(room, far, .1, 0);
    expect(model.rotation.x).toBe(0);
    actors.update(room, near, .16, 160);
    expect(model.rotation.x).toBeGreaterThan(.05);
    for (let i = 0; i < 12; i++) actors.update(room, near, .1, 260 + i * 100);
    expect(model.rotation.x).toBe(0);
    actors.dispose();
  });

  it('collects and wipes each service surface and unloads at the bar', () => {
    const layout = BUILDINGS.byId.get('smithfields-saloon')!.floors[0].layout;
    const room = new Group(), actor = new Group();
    actor.position.set(-4.31, layout.floorY, -1.8);
    room.add(actor);
    for (const fixture of layout.fixtures ?? []) {
      const model = new Group();
      model.name = fixture.id;
      model.position.set(fixture.position.x - layout.x, fixture.position.y, fixture.position.z - layout.z);
      room.add(model);
    }
    const surfaces = ['bar-counter', 'table-uno', 'table-center', 'table-maexchen', 'table-rear'];
    const random = vi.spyOn(Math, 'random').mockReturnValue(.75);
    const service = new SaloonService(room, actor);
    try {
      const player = new Vector3(0, layout.floorY, 7);
      const cleaned = new Set<string>(), emptied = new Set<string>();
      let maximumDistance = 0;
      for (let frame = 0; frame < 2800 && cleaned.size < surfaces.length; frame++) {
        service.update(.05, player, false);
        const { phase, fixture, held, dirty } = service.state;
        if (phase === 'cleaning' && fixture) {
          expect(dirty).not.toContain(fixture);
          expect(held).toBe('bottle');
          cleaned.add(fixture);
        }
        if (phase === 'unloading' && fixture) {
          expect(actor.position.toArray()).toEqual([-4.31, layout.floorY, -1.8]);
          emptied.add(fixture);
        }
        maximumDistance = Math.max(maximumDistance, actor.position.x + 4.31);
      }
      expect([...cleaned].sort()).toEqual(surfaces.sort());
      expect(emptied.size).toBeGreaterThanOrEqual(4);
      expect(maximumDistance).toBeGreaterThan(7);
    } finally {
      service.dispose();
      random.mockRestore();
    }
    expect(room.children.some(child => child.name.startsWith('saloon-empty-'))).toBe(false);
  });

  it('polishes a collected glass before putting it away at the counter', () => {
    const room = new Group(), actor = new Group();
    room.add(actor);
    const random = vi.spyOn(Math, 'random').mockReturnValue(.25);
    const service = new SaloonService(room, actor);
    const player = new Vector3(8, 0, 8);
    const phases: string[] = [];
    try {
      for (let frame = 0; frame < 340; frame++) {
        service.update(.05, player, false);
        const state = service.state;
        if (phases.at(-1) !== state.phase) phases.push(state.phase);
        if (state.phase === 'polishing') expect(state.held).toBe('glass');
        if (phases.includes('unloading') && state.phase === 'idle') {
          expect(state.held).toBeUndefined();
          expect(room.getObjectByName('saloon-empty-glass')?.visible).toBe(false);
          break;
        }
      }
      expect(phases).toEqual(['idle', 'collecting', 'cleaning', 'polishing', 'unloading', 'idle']);
    } finally {
      service.dispose();
      random.mockRestore();
    }
  });
});



it('keeps the hotel guest resting for the configured interval and routes her back downstairs', () => {
  const hotel = BUILDINGS.byId.get('hotel')!;
  const lobby = { interior: new Group(), layout: hotel.floors.find(f => f.id === 'ground')!.layout };
  const upper = { interior: new Group(), layout: hotel.floors.find(f => f.id === 'upper')!.layout };
  for (const { interior, layout } of [lobby, upper]) {
    interior.position.set(layout.x, 0, layout.z);
    interior.rotation.y = layout.yaw ?? 0;
  }
  const actor = new Group();
  actor.position.set(-6.36, lobby.layout.floorY, 5);
  lobby.interior.add(actor);
  const attach = vi.spyOn(SmartMeshPose, 'attach').mockReturnValue({
    apply: () => {}, rightHand: () => new Vector3(), reach: () => 0,
  } as unknown as SmartMeshPose);
  const guest = InteriorVisitorMotion.attach(actor, 'hotel_guest', lobby, upper)!;
  const player = new Vector3(20, 0, 20);
  const stair = lobby.layout.stairs!.find(stair => stair.toFloorId === 'upper')!;
  const desk = lobby.layout.fixtures!.find(fixture => fixture.id === 'reception-desk')!;
  const passesReception = () => {
    const x = actor.position.x + lobby.layout.x, z = actor.position.z + lobby.layout.z;
    return Math.abs(actor.position.y - lobby.layout.floorY) < .01
      && x > desk.position.x + desk.size.x / 2 && x < desk.position.x + desk.size.x / 2 + 1.1
      && Math.abs(z - desk.position.z) < .25;
  };
  let walkedPastReception = false;
  let stairFrames = 0;
  const advance = () => {
    const room = actor.parent;
    const previous = actor.position.clone();
    guest.update(player, .08);
    walkedPastReception ||= passesReception();
    const { x, y, z } = actor.position;
    if (y > stair.from.y + .03 && y < stair.to.y - .03) {
      stairFrames++;
      const t = (y - stair.from.y) / (stair.to.y - stair.from.y);
      expect(x + lobby.layout.x).toBeCloseTo(stair.from.x + (stair.to.x - stair.from.x) * t);
      expect(z + lobby.layout.z).toBeCloseTo(stair.from.z + (stair.to.z - stair.from.z) * t);
    }
    if (actor.parent === room && actor.userData.actorGesture === 'walking') {
      const movement = actor.position.clone().sub(previous);
      const forward = movement.x * Math.sin(actor.rotation.y) + movement.z * Math.cos(actor.rotation.y);
      expect(forward).toBeGreaterThan(0);
    }
  };
  try {
    for (let frame = 0; frame < 1250 && !guest.resting; frame++) advance();
    expect(guest.resting).toBe(true);
    expect(actor.parent).toBe(upper.interior);
    expect(walkedPastReception).toBe(true);
    expect(stairFrames).toBeGreaterThan(50);
    walkedPastReception = false;
    stairFrames = 0;
    let duration = 0;
    while (guest.resting && duration < 121) {
      advance();
      duration += .08;
    }
    expect(duration).toBeGreaterThanOrEqual(60);
    expect(duration).toBeLessThanOrEqual(120);
    expect(guest.resting).toBe(false);
    for (let frame = 0; frame < 600 && !walkedPastReception; frame++) advance();
    expect(actor.parent).toBe(lobby.interior);
    expect(stairFrames).toBeGreaterThan(50);
    expect(walkedPastReception).toBe(true);
  } finally {
    guest.dispose();
    attach.mockRestore();
  }
});
