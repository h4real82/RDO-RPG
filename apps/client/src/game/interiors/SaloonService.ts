import { CylinderGeometry, DoubleSide, Group, LatheGeometry, MathUtils, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three';

type Stop = { name: string; stand: Vector3; surface: Vector3; next: number; prop?: Group };
type Phase = 'idle' | 'walking' | 'collecting' | 'cleaning' | 'returning' | 'polishing' | 'unloading';

/** Room-local Smithfield's service route. The −Z end of the bar opens into the central aisle. */
export class SaloonService {
  private readonly home: Vector3;
  private readonly homeYaw: number;
  private readonly stops: Stop[];
  private readonly props: Group[] = [];
  private readonly glass = new MeshStandardMaterial({ color: '#c0d5ce', transparent: true, opacity: .38, roughness: .24, depthWrite: false, side: DoubleSide });
  private readonly amber = new MeshStandardMaterial({ color: '#674219', roughness: .27, metalness: .04 });
  private readonly label = new MeshStandardMaterial({ color: '#b39a67', roughness: .87 });
  private readonly glassShape = new LatheGeometry([
    new Vector2(0, 0), new Vector2(.049, 0), new Vector2(.051, .012), new Vector2(.055, .128),
    new Vector2(.049, .128), new Vector2(.045, .016), new Vector2(0, .016),
  ], 14);
  private readonly bottleShape = new LatheGeometry([
    new Vector2(0, 0), new Vector2(.043, 0), new Vector2(.045, .018), new Vector2(.044, .146),
    new Vector2(.038, .167), new Vector2(.019, .199), new Vector2(.018, .25), new Vector2(.021, .253),
    new Vector2(.021, .262), new Vector2(.012, .262), new Vector2(.012, .234),
  ], 14);
  private readonly labelShape = new CylinderGeometry(.045, .045, .068, 14, 1, true);
  private readonly handPosition = new Vector3();
  private readonly nextPosition = new Vector3();
  private route: Vector3[] = [];
  private job?: Stop;
  private held?: Group;
  private clock = 0;
  private availableAt = 8;
  private age = 0;
  private phase: Phase = 'idle';
  walking = false;

  constructor(private readonly room: Group, private readonly actor: Group) {
    this.home = actor.position.clone();
    this.homeYaw = actor.rotation.y;
    this.stops = [{ name: 'bar-counter', stand: this.home.clone(),
      surface: this.home.clone().add(new Vector3(.42, .99, .24)), next: 1 }];
    for (const name of ['table-uno', 'table-center', 'table-maexchen', 'table-rear']) {
      const fixture = room.getObjectByName(name);
      if (!fixture) continue;
      const blackjack = name === 'table-center';
      const stand = fixture.position.clone().add(new Vector3(blackjack ? -1.16 : -.83, 0, blackjack ? .24 : .83));
      const surface = fixture.position.clone().add(new Vector3(blackjack ? -.71 : -.43,
        name === 'table-maexchen' ? .87 : blackjack ? .885 : .907, blackjack ? .24 : .38));
      this.stops.push({ name, stand, surface, next: 1 + Math.random() * 6 });
    }
  }

  get atCounter(): boolean { return this.phase === 'idle'; }
  get action() { return { phase: this.phase, elapsed: this.age, holding: Boolean(this.held) }; }
  get state() {
    return { phase: this.phase, fixture: this.job?.name, elapsed: this.age,
      dirty: this.stops.filter(stop => stop.prop).map(stop => stop.name),
      held: this.held?.userData.kind as 'bottle' | 'glass' | undefined };
  }
  get contact(): Vector3 | undefined { return this.job?.surface; }

  update(delta: number, player: Vector3, visitorNear: boolean): void {
    this.walking = false;
    this.clock += delta;
    for (const stop of this.stops) {
      if (!stop.prop && stop !== this.job && this.clock >= stop.next) this.placeEmpty(stop);
    }
    this.age += delta;
    if (this.phase === 'idle') {
      if (visitorNear || this.clock < this.availableAt) return;
      const stop = this.stops.filter(item => item.prop && this.clock - item.next > 4)
        .sort((a, b) => a.next - b.next)[0];
      if (!stop) return;
      this.job = stop;
      this.route = this.routeTo(stop);
      this.enter(this.route.length ? 'walking' : 'collecting');
    } else if (this.phase === 'walking' || this.phase === 'returning') {
      if (this.walk(delta, player)) {
        if (this.phase === 'walking') this.enter('collecting');
        else this.prepareUnload();
      }
    } else if (this.phase === 'collecting' && this.age >= .75 && this.job) {
      this.held = this.job.prop;
      this.job.prop = undefined;
      this.enter('cleaning');
    } else if (this.phase === 'polishing' && this.age >= 2.6) {
      this.enter('unloading');
    } else if (this.phase === 'unloading' && this.age >= .95 && this.job) {
      if (this.held) this.held.visible = false;
      this.held = undefined;
      this.job.next = this.clock + 19 + Math.random() * 23;
      this.finish();
    } else if (this.phase === 'cleaning' && this.age >= 2.15 && this.job) {
      if (this.job.name === 'bar-counter') this.prepareUnload();
      else {
        this.route = this.routeTo(this.job).reverse().slice(1).concat(this.home);
        this.enter('returning');
      }
    }
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.age = 0;
  }

  private prepareUnload(): void {
    this.enter(this.held?.userData.kind === 'glass' ? 'polishing' : 'unloading');
  }

  private finish(): void {
    this.job = undefined;
    this.availableAt = this.clock + 5;
    this.enter('idle');
  }

  private routeTo(stop: Stop): Vector3[] {
    if (stop.name === 'bar-counter') return [];
    const y = this.home.y;
    return [new Vector3(this.home.x, y, -5.96), new Vector3(-1.72, y, -5.96),
      new Vector3(-1.72, y, stop.stand.z), stop.stand];
  }

  private walk(delta: number, player: Vector3): boolean {
    const target = this.route[0];
    if (!target) return true;
    const p = this.actor.position;
    const dx = target.x - p.x, dz = target.z - p.z, distance = Math.hypot(dx, dz);
    if (distance < .015) {
      p.copy(target);
      this.route.shift();
      return false;
    }
    const step = Math.min(1, 1.38 * delta / distance);
    this.nextPosition.copy(p).lerp(target, step);
    if (this.nextPosition.distanceTo(player) < .56 && this.nextPosition.distanceTo(player) < p.distanceTo(player)) return false;
    p.copy(this.nextPosition);
    this.walking = true;
    return false;
  }

  face(delta: number): void {
    const p = this.actor.position;
    const target = this.route[0] ?? (this.phase === 'collecting' || this.phase === 'cleaning' ? this.job?.surface : undefined);
    const yaw = target && p.distanceToSquared(target) > .003
      ? Math.atan2(target.x - p.x, target.z - p.z) : this.homeYaw;
    const turn = yaw - this.actor.rotation.y;
    this.actor.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-11 * delta));
  }

  carry(hand: Vector3): void {
    if (!this.held) return;
    this.held.position.copy(this.room.worldToLocal(this.handPosition.copy(hand)));
    this.held.position.y -= .095;
    this.held.rotation.set(.08, this.actor.rotation.y, -.12);
  }

  private placeEmpty(stop: Stop): void {
    const kind = Math.random() < .5 ? 'glass' : 'bottle';
    let prop = this.props.find(item => !item.visible && item.userData.kind === kind);
    if (!prop) {
      prop = new Group();
      prop.name = `saloon-empty-${kind}`;
      prop.userData.kind = kind;
      prop.userData.provenance = 'authored-gameplay';
      prop.add(kind === 'glass' ? new Mesh(this.glassShape, this.glass) : new Mesh(this.bottleShape, this.amber));
      if (kind === 'bottle') {
        const band = new Mesh(this.labelShape, this.label);
        band.position.y = .093;
        prop.add(band);
      }
      this.room.add(prop);
      this.props.push(prop);
    }
    prop.position.copy(stop.surface);
    prop.rotation.set(0, MathUtils.randFloat(0, Math.PI * 2), 0);
    prop.visible = true;
    stop.prop = prop;
    stop.next = this.clock;
  }

  dispose(): void {
    for (const prop of this.props) prop.removeFromParent();
    for (const geometry of [this.glassShape, this.bottleShape, this.labelShape]) geometry.dispose();
    for (const material of [this.glass, this.amber, this.label]) material.dispose();
  }
}
