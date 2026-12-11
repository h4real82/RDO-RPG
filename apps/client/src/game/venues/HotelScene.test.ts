// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { Group, Vector3 } from 'three';
import { HotelScene, hotelBedMarks } from './HotelScene';
import { HOTEL_BED } from './HotelBedTimeline';
import type { InteriorVisitorMotion } from '../interiors/InteriorVisitorMotion';
import type { RoomLayout } from '../buildings/BuildingTypes';

function fakeGuest() {
  const actor = new Group();
  const motion = {
    actor,
    resting: true,
    hotelApproach: [],
    restAtHotel: vi.fn(),
    setHotelBed: vi.fn(),
    stageHotel: vi.fn(),
    update: vi.fn(),
    resumeHotel: vi.fn(),
  };
  return motion as unknown as InteriorVisitorMotion & typeof motion;
}

const plan = {
  destination: { x: 0, y: 0, z: 0.8 },
  seat: { position: { x: 0, y: 0, z: 0.5 }, yaw: 0, lying: { x: 0, y: 0, z: 0.2 } },
  seatDoggy: { position: { x: 0, y: 0, z: 1.0 }, yaw: Math.PI },
  mattress: { x: 0, y: 0, z: .13 },
  garments: { x: .6, y: 0, z: 1 },
  skirtDrop: { x: 1, y: 0, z: .2 },
  notes: [{ x: 0, y: .6, z: .4 }, { x: .2, y: .6, z: .6 }],
  leave: { x: 1.6, y: 0, z: 2.6 },
  leaveVia: [{ x: 1, y: 0, z: 1.5 }],
};

describe('hotel bed anchors', () => {
  it('keeps both lovers on the mattress instead of the bed frame', () => {
    const layout = {
      x: -322.7087, z: -767.6314, yaw: -.1745, floorY: 120.6,
      footprint: [], walls: [], doors: [], props: [],
      fixtures: [{
        id: 'deluxe-bed', position: { x: -325.5, y: 120.6, z: -765 },
        size: { x: 1.74, y: .52, z: 2.1528 }, yaw: 0,
      }],
    } as unknown as RoomLayout;
    const marks = hotelBedMarks(layout);
    expect(marks).toBeTruthy();
    if (!marks) return;
    const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    const mattressTop = layout.floorY + .54;
    // Both anchors sit on the duvet, not sunk into the frame at floor level.
    expect(marks.seat.position.y).toBeCloseTo(mattressTop, 6);
    expect(marks.seatDoggy.position.y).toBeCloseTo(mattressTop, 6);
    // He kneels over her hips, then one body length behind them.
    expect(flat(marks.seat.position, marks.mattress)).toBeLessThan(.02);
    const behind = flat(marks.seatDoggy.position, marks.mattress);
    expect(behind).toBeGreaterThan(.3);
    expect(behind).toBeLessThan(.5);
    // She rests along the mattress, clear of head- and footboard.
    expect(flat(marks.mattress, marks.seat.lying)).toBeLessThan(.4);
  });
});

describe('hotel private room scene choreography', () => {
  it('runs the authored beats from undressing to paying and leaving', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const scene = new Group();
    const guest = fakeGuest();
    const upperFloor = new Group();
    upperFloor.position.set(-323, 0, -768);
    upperFloor.rotation.y = -.17;
    scene.add(upperFloor);
    const walkTo = vi.fn(() => true);
    const hotel = new HotelScene(root, guest, undefined, scene, () => undefined,
      () => 0, undefined, () => {}, new Group(), walkTo, upperFloor);

    expect(hotel.start('bed', plan)).toBe(true);
    const opened: number[] = [];
    let yeehawCaption = '';
    let banknotes = 0;
    let acted = false;
    let kneeled = false;
    const player = { x: 0, y: 0, z: .8 };
    const step = 1 / 30;
    for (let time = 0; time <= HOTEL_BED.done + 1; time += step) {
      hotel.tick(player, undefined, false, step);
      const overlay = root.querySelector('.rdo-hotel-privacy') as HTMLCanvasElement | null;
      if (overlay && overlay.style.visibility === 'visible' && overlay.style.opacity !== '0') opened.push(time);
      if (root.textContent?.includes('YEEHA!')) yeehawCaption = 'YEEHA!';
      banknotes = Math.max(banknotes, upperFloor.getObjectByName('hotel-banknotes')?.children.length ?? 0);
      const pose = hotel.bedSeat;
      if (pose && pose.weight > .9 && pose.kneel === 1) acted = true;
      if (guest.setHotelBed.mock.calls.some(call => Number(call[2] ?? 0) > .9)) kneeled = true;
      if (!hotel.active && time < HOTEL_BED.done - .1) throw new Error(`scene ended early at ${time}`);
    }

    expect(opened.length).toBeGreaterThan(0);
    expect(opened.at(-1)).toBeLessThan(HOTEL_BED.filterOff + 1);
    expect(acted).toBe(true);
    expect(kneeled).toBe(true);
    expect(yeehawCaption).toBe('YEEHA!');
    expect(banknotes).toBe(plan.notes.length);
    const bill = upperFloor.getObjectByName('hotel-banknote');
    expect(bill?.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, .6, .4))).toBeLessThan(.0001);
    upperFloor.visible = false;
    const visibleBills = () => {
      const bills: string[] = [];
      scene.traverseVisible(object => { if (object.name === 'hotel-banknote') bills.push(object.uuid); });
      return bills;
    };
    expect(visibleBills()).toHaveLength(0);
    upperFloor.visible = true;
    expect(visibleBills()).toHaveLength(plan.notes.length);
    expect(walkTo).toHaveBeenCalledTimes(1);
    expect(hotel.active).toBe(false);
    expect(root.querySelector('.rdo-hotel-privacy')).toBeNull();
    expect(root.textContent).not.toContain('YEEHA!');
    expect(guest.restAtHotel).toHaveBeenCalled();
    hotel.dispose();
    root.remove();
  });

  it('cancels cleanly and resets the actors', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const scene = new Group();
    const guest = fakeGuest();
    const hotel = new HotelScene(root, guest, undefined, scene, () => undefined,
      () => 0, undefined, () => {}, new Group());
    expect(hotel.start('bed', plan)).toBe(true);
    hotel.tick({ x: 0, y: 0, z: .8 }, undefined, false, 1 / 30);
    hotel.tick({ x: 0, y: 0, z: .8 }, undefined, false, HOTEL_BED.pay + .1);
    expect(scene.getObjectByName('hotel-banknote')).toBeDefined();
    expect(hotel.cancel()).toBe(true);
    expect(hotel.active).toBe(false);
    expect(root.querySelector('.rdo-hotel-privacy')).toBeNull();
    expect(scene.getObjectByName('hotel-banknote')).toBeUndefined();
    hotel.dispose();
    root.remove();
  });

  it('keeps the player walking to the foot of the bed before the mosaic starts', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const guest = fakeGuest();
    const hotel = new HotelScene(root, guest, undefined, new Group(), () => undefined,
      () => 0, undefined, () => {}, new Group());
    expect(hotel.start('bed', plan)).toBe(true);
    hotel.tick({ x: 0, y: 0, z: 4 }, new Vector3(0, 0, 3.6), false, 1 / 30);
    expect(root.querySelector('.rdo-hotel-privacy')).toBeNull();
    hotel.tick({ x: 0, y: 0, z: .8 }, undefined, false, 1 / 30);
    hotel.tick({ x: 0, y: 0, z: .8 }, undefined, false, 1 / 30);
    expect(root.querySelector('.rdo-hotel-privacy')).not.toBeNull();
    hotel.dispose();
    root.remove();
  });
});
