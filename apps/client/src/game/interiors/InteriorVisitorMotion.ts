import { BoxGeometry, CylinderGeometry, Group, LatheGeometry, MathUtils, Mesh, MeshStandardMaterial, SphereGeometry, Vector2, Vector3, type Object3D } from 'three';
import type { RoomLayout } from '../buildings/BuildingTypes';
import { sheriffFollowThrough } from './BartenderSkin';
import type { FlirtCue } from './SaloonFlirtShot';
import { SmartMeshPose } from './SmartMeshPose';

export type VisitorRole = 'sheriff' | 'hotel_guest';
type Posture = 'standing' | 'sitting' | 'office-idle' | 'drinking' | 'smoking' | 'bed-edge' | 'resting';
type OfficeIdle = 'leaning' | 'drinking' | 'smoking' | 'uniform';
type Stop = { point: Vector3; room: Group; posture: Posture; seconds: number; yaw?: number };
type Room = { interior: Group; layout: RoomLayout };
type BlocksMove = (from: Vector3, to: Vector3) => boolean;
const officeIdles: readonly OfficeIdle[] = ['leaning', 'drinking', 'smoking', 'uniform'];

/** Authored routes use the existing furniture anchors and the registered hotel stairs. */
export class InteriorVisitorMotion {
  private index = 0;
  private age = 0;
  private clock = 0;
  private stride = 0;
  private gait = 0;
  private seated = 1;
  private lying = 0;
  private look = 0;
  private nextGreeting = 0;
  private greeting = 0;
  private readonly from = new Vector3();
  private readonly next = new Vector3();
  private readonly player = new Vector3();
  private readonly drink = new Group();
  private readonly cigarette = new Group();
  private readonly smoke = new Group();
  private readonly drawer = new Group();
  private readonly propTarget = new Vector3();
  private readonly leftTarget = new Vector3();
  private readonly approachFrom = new Vector3();
  private readonly approachTo = new Vector3();
  private readonly followThrough: (weight: number) => void;
  private sceneStart?: Vector3;
  private hotelHold = 0;
  private bedOpen = 0;
  private bedAct = 0;
  private bedKneel = 0;
  private hotelYaw = 0;
  private readonly revolver = new Group();
  private idleIndex = Math.floor(Math.random() * officeIdles.length);

  static attach(actor: Group, role: VisitorRole, ground: Room, upper?: Room): InteriorVisitorMotion | undefined {
    const pose = SmartMeshPose.attach(actor);
    if (!pose) return;
    const { layout, interior } = ground;
    const home = actor.position.clone();
    const homeYaw = actor.rotation.y;
    const stop = (point: Vector3, posture: Posture = 'standing', seconds = 0, room = interior, yaw?: number): Stop =>
      ({ point, posture, seconds, room, yaw });
    const floor = (x: number, z: number, y = layout.floorY) => new Vector3(x - layout.x, y, z - layout.z);
    const seat = (seconds: number, posture: Posture = 'sitting') => stop(home, posture, seconds, interior, homeYaw);
    if (role === 'sheriff') {
      const desk = layout.fixtures?.find(fixture => fixture.id === 'sheriff-desk');
      const chair = layout.fixtures?.find(fixture => fixture.id === 'office-chair');
      if (!desk || !chair) return;
      const aisle = desk.position.x + desk.size.x / 2 + .68;
      const behind = desk.position.z - desk.size.z / 2 - .95;
      const route = [floor(layout.x + home.x + .62, layout.z + home.z), floor(aisle, behind),
        floor(aisle, desk.position.z + 1.12), floor(layout.x + .8, desk.position.z + 1.45)];
      const drawer = floor(desk.position.x - desk.size.x * .30, desk.position.z - desk.size.z / 2,
        layout.floorY + desk.size.y * .74);
      return new InteriorVisitorMotion(actor, role, pose, [
        seat(2), seat(8, 'office-idle'), seat(2), seat(8, 'office-idle'),
        ...route.map(point => stop(point)), stop(route.at(-1)!, 'standing', 4),
        ...route.slice(0, -1).reverse().map(point => stop(point)),
      ], chair.size.y * .47, drawer);
    }
    const stair = layout.stairs?.find(entry => entry.toFloorId === 'upper');
    const sofa = layout.fixtures?.find(fixture => fixture.id === 'lobby-sofa');
    const bed = upper?.layout.fixtures?.find(fixture => fixture.id === 'deluxe-bed');
    if (!stair || !sofa || !bed || !upper) return;
    const lobbyExit = floor(sofa.position.x + 1.45, sofa.position.z);
    const lobby = floor(layout.x + .5, sofa.position.z - .3);
    const reception = layout.fixtures?.find(fixture => fixture.id === 'reception-desk');
    const receptionAisle = reception ? reception.position.x + reception.size.x / 2 + .7 : layout.x;
    const entryZ = stair.from.z - 1.05;
    // Cross the lobby on the reception side of the lounge table. Only turn toward
    // the stair centreline once clear of the lower tread and its railing.
    const beforeReception = floor(receptionAisle, sofa.position.z - 1);
    const afterReception = floor(receptionAisle, entryZ);
    const stairEntry = floor(stair.from.x, entryZ);
    const stairFoot = floor(stair.from.x, stair.from.z, stair.from.y);
    const stairHead = floor(stair.to.x, stair.to.z, stair.to.y);
    const top = floor(stair.to.x, stair.to.z + 1.12, stair.to.y);
    const bedSide = bed.position.x + bed.size.x / 2 + .48;
    const hall = floor(bedSide, stair.to.z + 1.12, stair.to.y);
    const bedApproach = floor(bedSide, bed.position.z, stair.to.y);
    const mattress = floor(bed.position.x, bed.position.z - .10, stair.to.y);
    const bedEdge = stop(floor(bed.position.x + bed.size.x / 2 - .17, bed.position.z, stair.to.y),
      'bed-edge', .45, upper.interior, Math.PI / 2);
    const ascent = [lobbyExit, beforeReception, afterReception, stairEntry, stairFoot].map(point => stop(point));
    const landing = [stairHead, top, hall, bedApproach].map(point => stop(point, 'standing', 0, upper.interior));
    return new InteriorVisitorMotion(actor, role, pose, [
      seat(5), seat(4, 'drinking'), seat(3), seat(5, 'smoking'),
      stop(lobbyExit), stop(lobby, 'standing', 4), stop(lobbyExit), seat(6),
      ...ascent, ...landing, bedEdge, stop(mattress, 'resting', 90, upper.interior, 0), bedEdge,
      ...[...landing].reverse(), ...[...ascent].reverse(), seat(4),
    ], sofa.size.y * .57);
  }

  private constructor(readonly actor: Group, readonly role: VisitorRole, private readonly pose: SmartMeshPose,
    private readonly stops: Stop[], private readonly seatHeight: number, private readonly drawerAnchor?: Vector3) {
    this.followThrough = sheriffFollowThrough(actor);
    if (role === 'hotel_guest') {
      const glass = new LatheGeometry([
        new Vector2(0, 0), new Vector2(.037, 0), new Vector2(.037, .006),
        new Vector2(.006, .008), new Vector2(.006, .065), new Vector2(.05, .115),
        new Vector2(.048, .115), new Vector2(.003, .068),
      ], 16);
      this.drink.add(new Mesh(glass, new MeshStandardMaterial({ color: '#d1e4df', transparent: true, opacity: .65, roughness: .21 })));
      const liquid = new Mesh(new CylinderGeometry(.042, .009, .033, 16), new MeshStandardMaterial({ color: '#a83f33', roughness: .31 }));
      liquid.position.y = .09;
      this.drink.add(liquid);
    } else {
      this.drink.add(new Mesh(new LatheGeometry([
        new Vector2(0, -.105), new Vector2(.036, -.105), new Vector2(.038, .035),
        new Vector2(.016, .068), new Vector2(.014, .132), new Vector2(0, .132),
      ], 16), new MeshStandardMaterial({ color: '#522811', roughness: .23 })));
      this.drink.add(new Mesh(new CylinderGeometry(.0385, .0385, .055, 16),
        new MeshStandardMaterial({ color: '#d3ae68', roughness: .83 })));
      if (drawerAnchor && actor.parent) {
        const tray = new MeshStandardMaterial({ color: '#59402a', roughness: .86 });
        const brass = new MeshStandardMaterial({ color: '#aa8850', metalness: .65, roughness: .4 });
        const base = new Mesh(new BoxGeometry(.43, .04, .26), tray);
        base.position.set(0, -.07, .10);
        const front = new Mesh(new BoxGeometry(.44, .15, .045), tray);
        const pull = new Mesh(new BoxGeometry(.13, .025, .035), brass);
        pull.position.z = -.035;
        this.drawer.add(base, front, pull);
        this.drawer.visible = false;
        actor.parent.add(this.drawer);
      }
    }
    const paper = new Mesh(new CylinderGeometry(.0055, .0055, .09, 8), new MeshStandardMaterial({ color: '#e3d6bc' }));
    const ember = new Mesh(new CylinderGeometry(.0056, .0056, .011, 8), new MeshStandardMaterial({ color: '#a85228', emissive: '#a13a16', emissiveIntensity: .6 }));
    ember.position.y = .049;
    this.cigarette.add(paper, ember);
    for (let i = 0; i < 3; i++) {
      this.smoke.add(new Mesh(new SphereGeometry(.028, 8, 6), new MeshStandardMaterial({
        color: '#e0ded2', transparent: true, opacity: .18, depthWrite: false,
      })));
    }
    if (role === 'hotel_guest') {
      const steel = new MeshStandardMaterial({ color: '#282b2c', metalness: .72, roughness: .35 });
      const grip = new MeshStandardMaterial({ color: '#613e28', roughness: .85 });
      const barrel = new Mesh(new CylinderGeometry(.014, .019, .18, 10), steel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, .028, .115);
      const frame = new Mesh(new BoxGeometry(.048, .061, .10), steel);
      frame.position.set(0, .013, .019);
      const handle = new Mesh(new BoxGeometry(.038, .10, .047), grip);
      handle.position.set(0, -.035, -.03);
      handle.rotation.x = -.35;
      this.revolver.add(barrel, frame, handle);
    }
    for (const prop of [this.drink, this.cigarette, this.smoke, this.revolver]) {
      prop.scale.setScalar(1 / actor.scale.x);
      prop.visible = false;
      actor.add(prop);
    }
  }

  get resting(): boolean {
    return this.role === 'hotel_guest' && this.actor.userData.actorGesture === 'resting';
  }

  get hotelApproach(): Vector3[] {
    const rest = this.stops.findIndex(stop => stop.posture === 'resting');
    const first = this.stops.findIndex((stop, index) => index > 8 && stop.seconds === 0);
    return this.stops.slice(first, rest - 1).map(stop => stop.room.localToWorld(stop.point.clone()));
  }

  restAtHotel(seconds: number): void {
    const index = this.stops.findIndex(stop => stop.posture === 'resting');
    if (index < 0) return;
    this.index = index;
    this.age = 0;
    this.hotelHold = seconds;
    this.greeting = 0;
    this.nextGreeting = this.clock + seconds + 3;
  }

  /** Authored bed pose for the private room scene: open legs, kneeling and act rhythm. */
  setHotelBed(open: number, act: number, kneel = 0): void {
    this.bedOpen = MathUtils.clamp(open, 0, 1);
    this.bedAct = MathUtils.clamp(act, 0, 1);
    this.bedKneel = MathUtils.clamp(kneel, 0, 1);
    // Turning onto her knees also turns her around: rear towards the cowboy.
    this.hotelYaw = Math.PI * this.bedKneel;
  }

  reachLobbyProp(target: Vector3): void {
    this.pose.reach(target, .92);
  }

  resumeHotel(): void {
    if (this.resting) return;
    // The scripted return follows the recorded trail back to the interruption
    // point. Continue that segment instead of taking a shortcut to the sofa.
    this.greeting = 0;
  }

  stageHotel(room: Object3D, at: Vector3, facing: Vector3, delta: number, options: {
    moving?: boolean; greeting?: number; reach?: Vector3; armed?: boolean; leftHand?: boolean;
  } = {}): void {
    const actor = this.actor;
    if (actor.parent !== room) room.attach(actor);
    actor.position.copy(room.worldToLocal(at.clone()));
    const direction = room.worldToLocal(facing.clone()).sub(actor.position);
    if (direction.lengthSq() > .001) {
      const error = Math.atan2(direction.x, direction.z) - actor.rotation.y;
      actor.rotation.y += Math.atan2(Math.sin(error), Math.cos(error)) * (1 - Math.exp(-12 * delta));
    }
    this.clock += delta;
    this.seated *= Math.exp(-8 * delta);
    this.lying *= Math.exp(-8 * delta);
    this.updateGait(Boolean(options.moving), delta);
    this.pose.apply(this.clock, this.stride, Boolean(options.moving), this.seated, this.seatHeight,
      this.lying, .544, 0, options.greeting ?? 0, 0, this.gait);
    this.drink.visible = this.cigarette.visible = this.smoke.visible = false;
    this.revolver.visible = Boolean(options.armed);
    if (options.reach) this.pose.reach(options.reach, .95, options.leftHand);
    if (this.revolver.visible) {
      const hand = this.pose.rightHand();
      this.revolver.position.copy(actor.worldToLocal(hand.clone()));
      this.revolver.lookAt(facing);
    }
    actor.userData.actorGesture = options.armed ? 'robbery' : options.moving ? 'walking' : 'flirting';
  }

  update(position: { x: number; y: number; z: number }, delta: number, cue?: FlirtCue, blocks?: BlocksMove): boolean {
    delta = MathUtils.clamp(delta, 0, .08);
    this.clock += delta;
    this.revolver.visible = false;
    const stop = this.stops[this.index];
    const previous = this.stops[(this.index + this.stops.length - 1) % this.stops.length];
    const actor = this.actor;
    // Both levels share the same origin. Keep a stair traveller on the visible
    // side of the floor transition while the player follows it.
    if (stop.room !== previous.room && !actor.parent?.visible) {
      if (stop.room.visible) stop.room.attach(actor);
      else if (previous.room.visible) previous.room.attach(actor);
    }
    const room = actor.parent;
    if (!room) return false;
    this.player.set(position.x, position.y, position.z);
    room.worldToLocal(this.player);
    if (cue?.role === 'sheriff' || this.sceneStart) return this.updateFlirt(room, delta, cue, blocks);
    const p = actor.position;
    const dx = this.player.x - p.x, dz = this.player.z - p.z;
    const sameLevel = Math.abs(this.player.y - p.y) < .85;
    const distance = Math.hypot(dx, dz);
    if (sameLevel && distance < 2.5 && this.clock >= this.nextGreeting && stop.posture !== 'resting') {
      this.greeting = 1.35;
      this.nextGreeting = this.clock + 19;
    }
    this.greeting = Math.max(0, this.greeting - delta);
    let walkDistance = 0;
    const remaining = p.distanceTo(stop.point);
    const onBed = stop.posture === 'resting' || stop.posture === 'bed-edge';
    const leavingBed = previous.posture === 'resting' || previous.posture === 'bed-edge';
    const postureTransition = onBed || leavingBed;
    const travelX = stop.point.x - p.x;
    const travelZ = stop.point.z - p.z;
    const hasHeading = remaining > .012 && !postureTransition && Math.hypot(travelX, travelZ) > .002;
    const facingRoute = this.turnTowards(hasHeading ? Math.atan2(travelX, travelZ) : (stop.yaw ?? 0) + this.hotelYaw, delta);
    if (remaining > .012) {
      this.from.copy(p);
      this.next.copy(p).lerp(stop.point, Math.min(1, delta * (postureTransition ? .8 : 1.32) / remaining));
      const approachesPlayer = sameLevel && this.next.distanceTo(this.player) < .58
        && this.next.distanceToSquared(this.player) < this.from.distanceToSquared(this.player);
      if ((!hasHeading || facingRoute) && !approachesPlayer && this.greeting === 0) {
        if (!postureTransition) walkDistance = Math.hypot(this.next.x - p.x, this.next.z - p.z);
        p.copy(this.next);
      }
    } else {
      p.copy(stop.point);
      if (actor.parent !== stop.room) stop.room.attach(actor);
      this.age += delta;
      if (this.age >= (stop.posture === 'resting' ? this.hotelHold || stop.seconds : stop.seconds) && this.greeting === 0) {
        if (stop.posture === 'office-idle') {
          this.idleIndex = (this.idleIndex + 1 + Math.floor(Math.random() * (officeIdles.length - 1))) % officeIdles.length;
        }
        if (stop.posture === 'resting') this.hotelHold = 0;
        this.index = (this.index + 1) % this.stops.length;
        this.age = 0;
      }
    }
    const sheriff = this.role === 'sheriff';
    const moving = walkDistance > 0;
    this.updateGait(moving, delta, walkDistance);
    const sit = stop.posture === 'sitting' || stop.posture === 'office-idle' || stop.posture === 'drinking' || stop.posture === 'smoking';
    const blend = 1 - Math.exp(-6 * delta);
    const span = stop.point.distanceTo(previous.point);
    const progress = span > .012 ? MathUtils.smoothstep(1 - p.distanceTo(stop.point) / span, 0, 1) : 1;
    const targetLying = stop.posture === 'resting' ? progress : previous.posture === 'resting' ? 1 - progress : 0;
    let targetSeated = Number(sit && remaining < .35);
    if (stop.posture === 'bed-edge') targetSeated = progress;
    else if (previous.posture === 'bed-edge') targetSeated = 1 - progress;
    this.seated += (targetSeated - this.seated) * blend;
    this.lying += (targetLying - this.lying) * blend;
    const desiredLook = sameLevel && distance < 2.75 && stop.posture !== 'resting'
      ? MathUtils.clamp(MathUtils.euclideanModulo(Math.atan2(dx, dz) - actor.rotation.y + Math.PI, 2 * Math.PI) - Math.PI, -.85, .85) : 0;
    this.look += (desiredLook - this.look) * blend;
    const officeIdle = stop.posture === 'office-idle' && remaining < .04 ? officeIdles[this.idleIndex] : undefined;
    const activity = officeIdle ?? stop.posture;
    const usingProp = remaining < .04 && (activity === 'drinking' || activity === 'smoking');
    const age = officeIdle ? Math.max(0, this.age - 2.1) : this.age;
    const handToMouth = usingProp ? Math.pow(Math.max(0, Math.sin(age * 1.35)), 2) : 0;
    const wave = this.greeting > 0 ? Math.sin(Math.PI * this.greeting / 1.35) : 0;
    // Contact heights measured on the registered bed-v1 variant at the two anchors.
    this.pose.apply(this.clock, this.stride, moving, this.seated, onBed || leavingBed ? .504 : this.seatHeight,
      this.lying, .544, this.look, wave, handToMouth, this.gait,
      officeIdle === 'leaning' ? Math.sin(Math.PI * MathUtils.clamp(this.age / 8, 0, 1)) ** 2 : 0,
      sheriff, this.bedOpen, this.bedAct, this.bedKneel);
    const bottleTaken = !officeIdle || this.age > 1.35;
    this.drink.visible = usingProp && activity === 'drinking' && bottleTaken;
    this.cigarette.visible = usingProp && activity === 'smoking' && (!officeIdle || this.age > .65);
    if (officeIdle) this.updateOfficeHands(room, officeIdle);
    else this.drawer.visible = false;
    const prop = this.drink.visible ? this.drink : this.cigarette.visible ? this.cigarette : undefined;
    if (prop) {
      prop.position.copy(actor.worldToLocal(this.pose.rightHand(this.cigarette.visible)));
      prop.rotation.x = this.drink.visible ? -(sheriff ? 1.1 : .48) * handToMouth : officeIdle && this.age < 2.1 ? Math.PI / 2 : .8;
    }
    this.smoke.visible = this.cigarette.visible && (officeIdle ? age > .8 && handToMouth > .25 : this.age > .5);
    if (this.smoke.visible) {
      const tip = this.cigarette.localToWorld(this.propTarget.set(0, .055, 0));
      this.smoke.position.copy(actor.worldToLocal(tip));
      this.smoke.children.forEach((puff, index) => {
        if (!(puff instanceof Mesh)) return;
        const rise = (this.age * .68 + index / 3) % 1;
        puff.position.set(.14 * rise, .39 * rise, .08 * rise);
        puff.scale.setScalar(.65 + rise * 1.3);
        (puff.material as MeshStandardMaterial).opacity = .42 * (1 - rise);
      });
    }
    actor.userData.actorGesture = wave > .05 ? 'flirting' : moving ? 'walking'
      : remaining > .06 || stop.posture === 'resting' && this.lying < .95 ? 'transition' : activity;
    return false;
  }

  private turnTowards(yaw: number | undefined, delta: number): boolean {
    if (yaw === undefined) return true;
    const error = yaw - this.actor.rotation.y;
    const shortestTurn = Math.atan2(Math.sin(error), Math.cos(error));
    const applied = shortestTurn * (1 - Math.exp(-10 * delta));
    this.actor.rotation.y += applied;
    return Math.abs(shortestTurn - applied) < Math.PI / 3;
  }

  private updateGait(moving: boolean, delta: number, walkDistance = moving ? delta * 1.32 : 0): void {
    const sheriff = this.role === 'sheriff';
    this.gait = MathUtils.lerp(this.gait, Number(moving), 1 - Math.exp(-9 * delta));
    const cycleLength = sheriff ? .82 : .78;
    this.stride += walkDistance * (2 * Math.PI / cycleLength);
    if (sheriff) this.followThrough(this.gait * .82 * Math.sin(this.stride * 2 - 1.2));
  }

  private updateOfficeHands(room: Object3D, activity: OfficeIdle): void {
    const anchor = this.drawerAnchor;
    if (!anchor) return;
    const age = this.age;
    const drawerTravel = activity === 'drinking' ? MathUtils.smoothstep(age, .5, 1.25)
      * (1 - MathUtils.smoothstep(age, 1.7, 2.5)) : 0;
    this.drawer.visible = drawerTravel > .01;
    this.drawer.position.copy(anchor);
    this.drawer.position.z -= .22 * drawerTravel;
    if (activity === 'drinking' && age < 2.1) {
      this.propTarget.copy(this.drawer.position);
      this.propTarget.z -= .06;
      this.pose.reach(room.localToWorld(this.propTarget), Math.sin(Math.PI * age / 2.1) ** 2);
    } else if ((activity === 'smoking' && age < 2.1) || activity === 'leaning') {
      const rolling = activity === 'smoking';
      const sweep = rolling ? Math.sin(age * 17) * .024 : 0;
      this.propTarget.copy(anchor).add(this.approachFrom.set(.46 + sweep, .26, .04));
      this.leftTarget.copy(this.propTarget);
      this.leftTarget.x += .09 - sweep;
      const weight = Math.sin(Math.PI * MathUtils.clamp(age / (rolling ? 2.1 : 8), 0, 1)) ** 2;
      this.pose.reach(room.localToWorld(this.propTarget), weight);
      this.pose.reach(room.localToWorld(this.leftTarget), weight, true);
    } else if (activity === 'uniform') {
      const right = Math.sin(Math.PI * MathUtils.clamp((age - .6) / 2.2, 0, 1)) ** 2;
      const left = Math.sin(Math.PI * MathUtils.clamp((age - 3) / 2.2, 0, 1)) ** 2;
      this.propTarget.set(-.15, 1.04, .24).add(this.actor.position);
      this.leftTarget.set(.15, 1.04, .24).add(this.actor.position);
      this.pose.reach(room.localToWorld(this.propTarget), right);
      this.pose.reach(room.localToWorld(this.leftTarget), left, true);
    }
  }

  private updateFlirt(room: Object3D, delta: number, cue?: FlirtCue, blocks?: BlocksMove): boolean {
    const actor = this.actor;
    const p = actor.position;
    this.sceneStart ??= p.clone();
    this.drink.visible = this.cigarette.visible = this.smoke.visible = this.drawer.visible = false;
    const goal = cue ? this.player : this.sceneStart;
    const x = goal.x - p.x, z = goal.z - p.z;
    const distance = Math.hypot(x, z);
    const turning = distance > .02 && (cue || distance > .04);
    const facingRoute = this.turnTowards(turning ? Math.atan2(x, z) : undefined, delta);
    const stride = Math.min(delta * 1.05, distance - (cue ? .63 : 0));
    let moving = false;
    if (facingRoute && stride > .001 && this.seated < .18 && (!cue || cue.approaching)) {
      this.next.set(p.x + x * stride / distance, p.y, p.z + z * stride / distance);
      const from = room.localToWorld(this.approachFrom.copy(p));
      const to = room.localToWorld(this.approachTo.copy(this.next));
      if (!blocks?.(from, to) && (cue || this.next.distanceTo(this.player) > .57 || this.next.distanceTo(this.player) > p.distanceTo(this.player))) {
        p.copy(this.next);
        moving = true;
      }
    }
    if (!cue && (distance < .05 || facingRoute && !moving)) this.sceneStart = undefined;
    this.updateGait(moving, delta, moving ? stride : 0);
    this.seated *= Math.exp(-7 * delta);
    this.pose.apply(this.clock, this.stride, moving, this.seated, this.seatHeight, 0, 0,
      0, Math.max(cue?.reply ?? 0, .75 * (cue?.beckon ?? 0)), 0, this.gait, cue?.lean ?? 0, true);
    const touched = !!cue && cue.reach > .05 && distance < .92
      && this.pose.reach(cue.reachTarget, cue.reach) < .115 && cue.reach > .92;
    actor.userData.actorGesture = touched ? 'shoulder-touch' : cue ? moving ? 'approaching' : 'flirting' : 'transition';
    return touched;
  }

  dispose(): void {
    const materials = new Set<MeshStandardMaterial>();
    for (const prop of [this.drink, this.cigarette, this.smoke, this.drawer, this.revolver]) {
      prop.removeFromParent();
      for (const child of prop.children) {
        if (!(child instanceof Mesh)) continue;
        child.geometry.dispose();
        materials.add(child.material as MeshStandardMaterial);
      }
    }
    for (const material of materials) material.dispose();
  }
}
