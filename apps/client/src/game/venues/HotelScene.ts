import { Group, PointLight, Vector3, type Camera, type Object3D } from 'three';
import type { Position, RoomLayout } from '../buildings/BuildingTypes';
import { toWorld } from '../buildings/RoomTransform';
import { WalletService } from '../economy/WalletService';
import type { BedSeatPose } from '../player/CowboyAvatar';
import type { InteriorVisitorMotion } from '../interiors/InteriorVisitorMotion';
import {
  HOTEL_BED, HOTEL_BED_FLIP_SECONDS, hotelBedBeat, hotelBedCues,
  type HotelBedCue,
} from './HotelBedTimeline';
import { HotelMoneyThrow } from './HotelMoneyThrow';
import { applyNudityTint, type NudityTint } from './HotelNudityTint';
import { HotelSceneAudio } from './HotelSceneAudio';
import { HotelUndressProps } from './HotelUndressProps';

export type HotelAction = 'room' | 'bed' | 'robbery' | 'saloon';

type HotelPlan = {
  destination: Position;
  clerk?: Group;
  seat?: Omit<BedSeatPose, 'weight' | 'recline'> & { lying: Position };
  seatDoggy?: { position: Position; yaw: number };
  mattress?: Position;
  garments?: Position;
  skirtDrop?: Position;
  notes?: Position[];
  leave?: Position;
  leaveVia?: Position[];
};

type Play = {
  kind: HotelAction;
  plan: HotelPlan;
  time: number;
  arrived: boolean;
  guestAt: Vector3;
  trail: Vector3[];
  settling?: boolean;
  preparing: boolean;
  seen: number;
  leaving: boolean;
};

const MOSAIC_BLOCK_SIZE = 10;

const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const point = (p: Position) => new Vector3(p.x, p.y, p.z);

export function hotelBedMarks(layout: RoomLayout) {
  const bed = layout.fixtures?.find(fixture => fixture.id === 'deluxe-bed');
  if (!bed) return;
  const stand = (x: number, z: number, y = layout.floorY) => toWorld(layout, { x, y, z });
  const yaw = layout.yaw ?? 0;
  return {
    side: stand(bed.position.x + bed.size.x / 2 + .54, bed.position.z),
    seat: {
      // The lady rests along the bed's long axis with her head towards -z. The
      // cowboy stands at the foot, faces her and jumps on top; +PI turns him
      // around so his face points to her head instead of the footboard.
      position: stand(bed.position.x, bed.position.z - .10, layout.floorY + .54),
      yaw: Math.PI + yaw,
      lying: stand(bed.position.x, bed.position.z + .24),
    },
    // After she turns onto her knees he kneels behind her, facing her head.
    seatDoggy: {
      position: stand(bed.position.x, bed.position.z + .28, layout.floorY + .54),
      yaw: Math.PI + yaw,
    },
    mattress: stand(bed.position.x, bed.position.z - .10),
    corner: stand(bed.position.x + bed.size.x / 2 + .54, bed.position.z + bed.size.z / 2 + .66),
    foot: stand(bed.position.x, bed.position.z + bed.size.z / 2 + .66),
    leave: stand(bed.position.x + bed.size.x / 2 + 1.55, bed.position.z + bed.size.z / 2 + 2.25),
    garments: stand(bed.position.x + .62, bed.position.z + bed.size.z / 2 + .42),
    skirtDrop: stand(bed.position.x + bed.size.x / 2 + .48, bed.position.z + .28),
    notes: [
      stand(bed.position.x - .34, bed.position.z + .18, layout.floorY + .84),
      stand(bed.position.x + .30, bed.position.z + .42, layout.floorY + .85),
      stand(bed.position.x + .02, bed.position.z + .80, layout.floorY + .83),
      stand(bed.position.x - .28, bed.position.z + .95, layout.floorY + .84),
      stand(bed.position.x + .38, bed.position.z + .98, layout.floorY + .82),
      stand(bed.position.x - .10, bed.position.z + .52, layout.floorY + .86),
      stand(bed.position.x + .16, bed.position.z + .68, layout.floorY + .84),
      stand(bed.position.x - .40, bed.position.z + .72, layout.floorY + .83),
    ],
    screenBounds: [-1, 1].flatMap(x => [-1, 1].flatMap(z => [0, 1.58].map(y =>
      toWorld(layout, { x: bed.position.x + x * (bed.size.x / 2 + .12),
        y: layout.floorY + y, z: bed.position.z + z * (bed.size.z / 2 + .12) })))),
  };
}

/** The caller provides actual traversal checks. Intermediate points route around fixtures. */
export function findHotelWalk(from: Position, destination: Position, via: Position[],
  reachable: (from: Position, to: Position) => boolean): Position[] | undefined {
  const nodes = [from, destination, ...via];
  const cost = nodes.map(() => Infinity);
  const parent = nodes.map(() => -1);
  const remaining = new Set(nodes.keys());
  cost[0] = 0;
  while (remaining.size) {
    let best = -1;
    for (const index of remaining) if (best === -1 || cost[index] < cost[best]) best = index;
    if (!Number.isFinite(cost[best])) return;
    if (best === 1) {
      const path = [];
      for (let index = 1; index > 0; index = parent[index]) path.unshift(nodes[index]);
      return path;
    }
    remaining.delete(best);
    for (const index of remaining) {
      const next = cost[best] + distance(nodes[best], nodes[index]);
      if (next < cost[index] && reachable(nodes[best], nodes[index])) {
        cost[index] = next;
        parent[index] = best;
      }
    }
  }
}

export class HotelScene {
  private play?: Play;
  private overlay?: HTMLCanvasElement;
  private caption?: HTMLDivElement;
  private returnWalk?: { points: Vector3[]; position: Vector3 };
  private robbed = false;
  private clerkGesture = 0;
  private clock = 0;
  private clasp?: Vector3;
  private glow?: PointLight;
  private readonly facing = new Vector3();
  private readonly audio = new HotelSceneAudio();
  private readonly props: HotelUndressProps;
  private readonly money: HotelMoneyThrow;
  private womanTint?: NudityTint;
  private manTint?: NudityTint;
  private readonly tintAmounts = { woman: 0, man: 0 };

  constructor(private readonly root: HTMLElement, private readonly guest: InteriorVisitorMotion | undefined,
    private readonly lobby: Group | undefined,
    private readonly world: Object3D,
    private readonly visibleRoom: (position: Position) => Group | undefined,
    private readonly support: (from: Position, to: Position) => number | undefined,
    private readonly clerk: Group | undefined, private readonly changed: () => void,
    private readonly avatar?: Group,
    private readonly walkTo?: (target: Position, via?: Position[]) => boolean, banknoteFloor?: Group) {
    this.props = new HotelUndressProps(world);
    this.money = new HotelMoneyThrow(world, banknoteFloor);
  }

  get active(): boolean { return this.play !== undefined; }
  get waitingForGuide(): boolean { return this.play?.preparing ?? false; }
  get controlsGuest(): boolean { return this.active || this.returnWalk !== undefined; }
  get handTarget(): Vector3 | undefined { return this.clasp; }

  /** Player pose: he kneels over her (missionary) and then behind her (doggy). */
  get bedSeat(): BedSeatPose | undefined {
    const play = this.play;
    const seat = play?.plan.seat;
    const behind = play?.plan.seatDoggy;
    if (!play || !seat || !behind || !this.overlay) return;
    const beat = hotelBedBeat(play.time);
    if (beat.onBed <= .001) {
      // Still standing at the foot of the bed: turn him towards her so he faces
      // the mattress before he jumps on.
      return { position: seat.position, yaw: seat.yaw, weight: .001, recline: 0, kneel: 0 };
    }
    const base = point(seat.position).lerp(point(behind.position), beat.flip);
    // Jump arc; peaks halfway through the climb onto the bed.
    base.y += Math.sin(Math.PI * Math.min(1, beat.onBed)) * .62;
    const yaw = seat.yaw + (behind.yaw - seat.yaw) * beat.flip;
    const bob = beat.rhythm * (.05 + .06 * beat.flip);
    base.x += Math.sin(yaw) * bob;
    base.z += Math.cos(yaw) * bob;
    base.y += beat.rhythm * .03;
    // Kneeling over her, then leaning forward into her when he takes her from behind.
    const fade = .58 > 0 ? beat.recline / .58 : 0;
    const recline = (-.05 * (1 - beat.flip) - .30 * beat.flip) * fade;
    return { position: base, yaw, weight: beat.onBed, recline, kneel: 1 };
  }

  /** Dev probe for the QA preview API (not used by gameplay). */
  tintProbe(): { woman: boolean; man: boolean; womanAmount: number; manAmount: number } {
    return {
      woman: Boolean(this.womanTint), man: Boolean(this.manTint),
      womanAmount: this.tintAmounts.woman, manAmount: this.tintAmounts.man,
    };
  }

  get focusesBed(): boolean {
    return this.play?.kind === 'bed' || (this.play?.kind === 'room' && this.play.arrived);
  }

  get actionFocus(): Position | undefined {
    const play = this.play;
    if (!play?.arrived || play.kind !== 'robbery' && play.kind !== 'saloon') return;
    if (play.kind === 'robbery' && play.plan.clerk) {
      return play.plan.clerk.getWorldPosition(new Vector3()).add(new Vector3(0, 1.2, 0));
    }
    return { ...play.plan.destination, y: play.plan.destination.y + 1.1 };
  }
  get canRob(): boolean { return !this.robbed; }

  start(kind: HotelAction, plan: HotelPlan): boolean {
    if (!this.guest || this.controlsGuest || kind === 'robbery' && (this.robbed || !plan.clerk)) return false;
    const guestAt = this.guest.actor.getWorldPosition(new Vector3());
    this.play = { kind, plan, time: 0, arrived: false, preparing: kind === 'room', guestAt,
      trail: [guestAt.clone()], seen: 0, leaving: false };
    this.audio.enable();
    this.money.clear();
    // A repeat visit starts with her already lying on the bed: hold the pose while
    // the player walks over from the foot of the bed.
    if (kind === 'bed') this.guest.restAtHotel(600);
    return true;
  }

  cancel(): boolean {
    if (!this.play || this.play.settling) return false;
    this.finish(false);
    return true;
  }

  renderPrivacy(frame: HTMLCanvasElement, camera: Camera, corners: Position[]): void {
    const overlay = this.overlay;
    if (!overlay || overlay.style.visibility === 'hidden') return;

    const projected = corners.map(corner => point(corner).project(camera));
    const x = projected.map(p => (1 + p.x) / 2);
    const y = projected.map(p => (1 - p.y) / 2);
    const left = Math.max(0, Math.floor(Math.min(...x) * frame.width));
    const top = Math.max(0, Math.floor(Math.min(...y) * frame.height));
    const right = Math.min(frame.width, Math.ceil(Math.max(...x) * frame.width));
    const bottom = Math.min(frame.height, Math.ceil(Math.max(...y) * frame.height));
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0 || ![left, top, width, height].every(Number.isFinite)) {
      overlay.style.visibility = 'hidden';
      return;
    }

    const columns = Math.max(1, Math.round((width / frame.width) * frame.clientWidth / MOSAIC_BLOCK_SIZE));
    const rows = Math.max(1, Math.round((height / frame.height) * frame.clientHeight / MOSAIC_BLOCK_SIZE));
    if (overlay.width !== columns) overlay.width = columns;
    if (overlay.height !== rows) overlay.height = rows;
    const context = overlay.getContext('2d');
    if (!context) return;

    // Read the WebGL canvas immediately after rendering, before the browser presents it.
    context.drawImage(frame, left, top, width, height, 0, 0, columns, rows);
    overlay.style.left = `${100 * left / frame.width}%`;
    overlay.style.top = `${100 * top / frame.height}%`;
    overlay.style.width = `${100 * width / frame.width}%`;
    overlay.style.height = `${100 * height / frame.height}%`;
    overlay.style.visibility = 'visible';
  }

  dispose(): void {
    this.play = undefined;
    this.returnWalk = undefined;
    this.hideEffects();
    this.womanTint?.set(0);
    this.manTint?.set(0);
    this.audio.dispose();
    this.props.dispose();
    this.money.dispose();
  }

  tick(player: Position, nextStep: Position | undefined, blocked: boolean, delta: number): void {
    const guest = this.guest;
    if (!guest) return;
    // Clamp animation steps, while scene beats track the runtime clock.
    const elapsed = Math.max(0, delta);
    delta = Math.min(.08, elapsed);
    this.clock += elapsed;
    this.animateClerk(player);
    this.clasp = undefined;
    const play = this.play;
    if (!play) {
      this.walkBack(delta);
      return;
    }
    if (play.settling) return;
    const p = point(player);
    const room = this.visibleRoom(player) ?? this.world;
    if (play.preparing) {
      const direction = (nextStep ? point(nextStep) : p.clone()).sub(p).setY(0).normalize();
      const mark = p.clone().addScaledVector(direction, .54).add(new Vector3(-direction.z, 0, direction.x).multiplyScalar(.34));
      const height = this.support(player, mark);
      if (height === undefined) mark.copy(p).addScaledVector(direction, .32);
      else mark.y = height;
      const moving = this.moveGuest(play.guestAt, mark, delta, 1.55);
      const close = play.guestAt.distanceTo(p) < .93;
      if (close) this.clasp = play.guestAt.clone().lerp(p, .50).add(new Vector3(0, .99, 0));
      guest.stageHotel(room, play.guestAt, p, delta, { moving, reach: this.clasp, leftHand: true });
      play.time += elapsed;
      if (!moving || play.guestAt.distanceTo(mark) < .08 || play.time > 2.6) play.preparing = false;
      return;
    }
    const walking = nextStep !== undefined;
    if (blocked || !walking && !play.arrived && distance(player, play.plan.destination) > .36) {
      this.finish(false);
      return;
    }
    if (!play.arrived && !walking) {
      play.arrived = true;
      play.time = 0;
      play.seen = 0;
    }
    if (play.kind === 'robbery' || play.kind === 'saloon') {
      this.updateSocial(play, player, room, delta, elapsed);
      return;
    }
    this.updatePrivate(play, player, room, delta, elapsed);
  }

  /** Lobby beats that do not enter the private room: robbery and saloon visit. */
  private updateSocial(play: Play, player: Position, room: Object3D, delta: number, elapsed: number): void {
    const guest = this.guest!;
    const p = point(player);
    if (!play.arrived) {
      const tail = play.trail.at(-1)!;
      if (tail.distanceTo(p) > .21) play.trail.push(p.clone());
      const head = play.trail[Math.max(0, play.trail.length - 5)] ?? tail;
      const moving = this.moveGuest(play.guestAt, head, delta, 3.1);
      const facing = head.distanceToSquared(play.guestAt) > .02 ? head : p;
      guest.stageHotel(room, play.guestAt, facing, delta, { moving });
      return;
    }
    play.time += elapsed;
    if (play.kind === 'saloon') {
      const atBar = p.clone().add(new Vector3(.65, 0, 0));
      const moving = this.moveGuest(play.guestAt, atBar, delta, 2);
      guest.stageHotel(room, play.guestAt, p, delta, { moving, greeting: Math.sin(Math.min(1, play.time / 3) * Math.PI) });
      this.showCaption('„Auf dich, Cowboy. Jetzt erzähl mir von deiner Reise.“');
      if (play.time >= 4) this.finish(true);
      return;
    }
    const clerk = play.plan.clerk!;
    const clerkPoint = clerk.getWorldPosition(this.facing).add(new Vector3(0, 1.36, 0));
    const mark = p.clone().add(new Vector3(.12, 0, .77));
    const moving = this.moveGuest(play.guestAt, mark, delta, 2.5);
    if (moving && play.guestAt.distanceTo(mark) > .22) {
      play.time = 0;
      guest.stageHotel(room, play.guestAt, mark, delta, { moving });
      return;
    }
    const armed = play.time > .95;
    this.clerkGesture = armed ? 1 : 0;
    const aim = clerkPoint.clone().sub(play.guestAt).setY(0).normalize().multiplyScalar(.61)
      .add(play.guestAt).add(new Vector3(0, 1.30, 0));
    guest.stageHotel(room, play.guestAt, clerkPoint, delta, { moving, armed, reach: armed ? aim : undefined });
    if (armed) this.showCaption('„Hände hoch. Die Kasse, bitte.“');
    if (play.time >= 3.3) {
      play.settling = true;
      this.robbed = true;
      void WalletService.settlePot(25, 'hotel-reception-heist').then(() => {
        this.changed();
        if (this.play === play) this.finish(true, '+25 Coins');
      }).catch(error => {
        this.robbed = false;
        if (this.play === play) this.finish(false);
        console.error('Could not credit hotel robbery.', error);
      });
    }
  }


  /** Private room beats: undress, jump onto the bed, act, shout, dress, pay, leave. */
  private updatePrivate(play: Play, player: Position, room: Object3D, delta: number, elapsed: number): void {
    const guest = this.guest!;
    if (!play.arrived) {
      if (play.kind === 'bed') {
        guest.update(player, delta);
        return;
      }
      const p = point(player);
      const tail = play.trail.at(-1)!;
      if (tail.distanceTo(p) > .21) play.trail.push(p.clone());
      const head = play.trail[Math.max(0, play.trail.length - 5)] ?? tail;
      const moving = this.moveGuest(play.guestAt, head, delta, 3.4);
      const facing = head.distanceToSquared(play.guestAt) > .02 ? head : p;
      guest.stageHotel(room, play.guestAt, facing, delta, { moving });
      return;
    }
    if (!this.overlay) this.beginPrivacy(play);
    play.time += elapsed;
    const beat = hotelBedBeat(play.time);
    for (const cue of hotelBedCues(play.seen, play.time)) this.fire(cue, play, player);
    play.seen = play.time;

    const overlay = this.overlay;
    if (overlay) {
      overlay.style.opacity = beat.filter > .001 ? String(beat.filter) : '0';
      overlay.style.visibility = beat.filter > .001 ? 'visible' : 'hidden';
    }
    if (this.glow) this.glow.intensity = .7 * beat.filter;
    if (beat.caption) this.showCaption(beat.caption);
    else this.clearCaption();

    guest.setHotelBed(beat.guestOpen * .45, beat.guestAct, beat.flip);
    guest.update(player, delta);
    this.ensureTints();
    this.tintAmounts.woman = beat.bareGuest;
    this.tintAmounts.man = beat.barePlayer;
    this.womanTint?.set(beat.bareGuest);
    this.manTint?.set(beat.barePlayer);
    this.money.update(beat.money);

    if (play.time >= HOTEL_BED.done) this.finish(true);
  }

  /** Applies the shader recolour once the woman / cowboy models are available. */
  private ensureTints(): void {
    if (!this.womanTint && this.guest) {
      this.womanTint = applyNudityTint(this.guest.actor, {
        skin: '#d9ab86', lowFrom: .02, lowTo: .08, highFrom: .78, highTo: .84,
      });
    }
    // The cowboy GLB loads asynchronously; wait for the real model before patching.
    if (!this.manTint && this.avatar?.getObjectByName('cowboy-source-model')) {
      this.manTint = applyNudityTint(this.avatar, {
        // Nude below the neck: trousers, coat and shirt become skin; boots and hat stay.
        skin: '#cf9a70', lowFrom: 22, lowTo: 30, highFrom: 146, highTo: 158,
      });
    }
  }

  private beginPrivacy(play: Play): void {
    const overlay = document.createElement('canvas');
    overlay.className = 'rdo-hotel-privacy';
    overlay.style.visibility = 'hidden';
    overlay.style.opacity = '0';
    overlay.setAttribute('aria-label', 'Private Auszeit');
    this.root.append(overlay);
    this.overlay = overlay;
    play.seen = 0;
    this.audio.enable();
    this.ensureTints();
    // A warm practical above the mattress keeps the mosaic readable.
    if (play.plan.seat && !this.glow) {
      const light = new PointLight(0xffd6a2, 0, 7, 1.4);
      light.position.copy(point(play.plan.seat.position)).add(new Vector3(0, 2.2, .4));
      this.world.add(light);
      this.glow = light;
    }
    // Keep her on the mattress for the whole scene plus the afterglow.
    this.guest?.restAtHotel(HOTEL_BED.done + 12);
  }

  private fire(cue: HotelBedCue, play: Play, player: Position): void {
    switch (cue) {
      case 'filter-on':
        this.audio.enable();
        break;
      case 'pants-off':
        if (play.plan.garments) this.props.drop('denim', point(play.plan.garments));
        this.audio.rustle(1);
        break;
      case 'skirt-off':
        if (play.plan.skirtDrop) this.props.drop('skirt', point(play.plan.skirtDrop));
        this.audio.rustle(.85);
        break;
      case 'mount':
        this.audio.thump();
        break;
      case 'act':
        this.audio.startAct(HOTEL_BED.flip - HOTEL_BED.act, false, false);
        break;
      case 'flip':
        this.audio.startAct(HOTEL_BED.yeehaw - HOTEL_BED.flip - HOTEL_BED_FLIP_SECONDS, true, true);
        break;
      case 'yeehaw':
        this.audio.stopAct();
        this.audio.yeehaw();
        break;
      case 'dismount':
        this.audio.rustle(.7);
        break;
      case 'pants-on':
        this.props.remove('denim');
        this.audio.rustle(.8);
        break;
      case 'filter-off':
        this.audio.stopAct();
        break;
      case 'pay': {
        const hand = point(player).add(new Vector3(0, 1.05, 0));
        this.money.throwFrom(hand, (play.plan.notes ?? []).map(note => point(note)));
        this.audio.money();
        break;
      }
      case 'leave':
        if (!play.leaving && play.plan.leave) {
          play.leaving = true;
          this.walkTo?.(play.plan.leave, play.plan.leaveVia);
        }
        break;
      case 'done':
        this.props.remove('skirt');
        this.guest?.restAtHotel(10);
        break;
    }
  }

  private moveGuest(position: Vector3, target: Vector3, delta: number, speed: number): boolean {
    const remaining = position.distanceTo(target);
    if (remaining < .02) return false;
    position.lerp(target, Math.min(1, delta * speed / remaining));
    return true;
  }

  private finish(completed: boolean, message?: string): void {
    const play = this.play;
    this.play = undefined;
    this.hideEffects();
    if (!completed) this.money.clear();
    this.audio.stopAct();
    this.props.remove('denim');
    this.womanTint?.set(0);
    this.manTint?.set(0);
    this.tintAmounts.woman = 0;
    this.tintAmounts.man = 0;
    this.guest?.setHotelBed(0, 0, 0);
    if (this.guest?.resting) this.guest.restAtHotel(6);
    if (!play || !this.guest) return;
    if (play.kind === 'saloon' || play.kind === 'robbery'
      || play.kind === 'room' && !completed && !this.guest.resting
      || play.kind === 'bed' && !completed) {
      const position = this.guest.actor.getWorldPosition(new Vector3());
      this.returnWalk = { position, points: [...play.trail].reverse() };
    }
    if (message) {
      const status = document.createElement('div');
      status.className = 'rdo-hotel-caption';
      status.setAttribute('role', 'status');
      status.textContent = message;
      this.root.append(status);
      this.caption = status;
      this.captionUntil = this.clock + 2.5;
    }
  }

  private captionUntil = Infinity;

  private walkBack(delta: number): void {
    const route = this.returnWalk;
    if (!route || !this.guest) return;
    const next = route.points[0];
    if (!next) {
      if (this.lobby) this.lobby.attach(this.guest.actor);
      this.guest.resumeHotel();
      this.returnWalk = undefined;
      return;
    }
    const moving = this.moveGuest(route.position, next, delta, 2);
    if (route.position.distanceTo(next) < .04) route.points.shift();
    this.guest.stageHotel(this.visibleRoom(route.position) ?? this.world, route.position,
      route.points[0] ?? next, delta, { moving });
  }

  private showCaption(message: string): void {
    if (!this.caption) {
      this.caption = document.createElement('div');
      this.caption.className = 'rdo-hotel-caption';
      this.caption.setAttribute('role', 'status');
      this.root.append(this.caption);
    }
    this.caption.textContent = message;
    this.caption.classList.toggle('rdo-hotel-caption--shout', message === 'YEEHA!');
    this.captionUntil = Infinity;
  }

  private clearCaption(): void {
    if (!this.caption) return;
    this.caption.remove();
    this.caption = undefined;
  }

  private hideEffects(): void {
    this.overlay?.remove();
    this.overlay = undefined;
    this.caption?.remove();
    this.caption = undefined;
    this.glow?.removeFromParent();
    this.glow = undefined;
  }

  private animateClerk(player: Position): void {
    if (this.captionUntil <= this.clock) {
      this.caption?.remove();
      this.caption = undefined;
      this.captionUntil = Infinity;
    }
    if (!this.clerk) return;
    const idle = Math.sin(this.clock * 2.2);
    const nervous = this.clerkGesture > 0 && this.play?.kind === 'robbery';
    const nearby = this.clerk.getWorldPosition(this.facing).distanceTo(point(player)) < 3.1;
    const nod = this.clerk.getObjectByName('clerk-neck');
    if (nod) nod.rotation.x = nervous ? .11 : nearby ? .075 * idle : .025 * idle;
    for (const [side, sign] of [['right', -1], ['left', 1]] as const) {
      const shoulder = this.clerk.getObjectByName(`clerk-${side}-shoulder`);
      const elbow = this.clerk.getObjectByName(`clerk-${side}-elbow`);
      if (shoulder) shoulder.rotation.set(nervous ? -1.45 : nearby ? -.12 - .13 * idle : -.04, 0, nervous ? sign * .65 : 0);
      if (elbow) elbow.rotation.x = nervous ? -1.38 : -.15 + idle * .035;
    }
    if (!nervous) this.clerkGesture = 0;
  }
}

