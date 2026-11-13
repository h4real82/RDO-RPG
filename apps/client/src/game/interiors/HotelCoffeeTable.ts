import {
  BoxGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, SphereGeometry, Vector2, Vector3,
} from 'three';

export function createHotelCoffeeTable(width: number, depth: number): Group {
  const table = new Group();
  const metal = new MeshStandardMaterial({ color: '#5d4630', metalness: .72, roughness: .37 });
  const bronze = new MeshStandardMaterial({ color: '#b19b68', metalness: .67, roughness: .32 });
  const glass = new MeshPhysicalMaterial({ color: '#b8d4ca', transparent: true, opacity: .46, roughness: .12, depthWrite: false });
  const ceramic = new MeshStandardMaterial({ color: '#55473e', roughness: .71 });
  const herbs = new MeshStandardMaterial({ color: '#6a6942', roughness: 1 });
  const water = new MeshStandardMaterial({ color: '#695039', roughness: .42 });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: MeshStandardMaterial) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    table.add(mesh);
  };
  const top = .54;
  box(width, .042, depth, 0, top, 0, glass);
  for (const side of [-1, 1]) {
    box(.044, .043, depth, side * (width / 2 - .023), top, 0, bronze);
    box(width, .043, .044, 0, top, side * (depth / 2 - .023), bronze);
    box(.04, .04, depth * .8, side * width * .38, .13, 0, metal);
    for (const end of [-1, 1]) {
      box(.053, top, .053, side * width * .38, top / 2, end * depth * .36, metal);
    }
  }
  const pottery = (name: string, x: number, z: number, profile: number[][]) => {
    const mesh = new Mesh(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 18), ceramic);
    mesh.name = name;
    mesh.position.set(x, top + .024, z);
    table.add(mesh);
  };
  pottery('hotel-coffee-ashtray', .17, .31, [[0,0],[.11,0],[.125,.018],[.12,.046],[.099,.047],[.086,.015],[0,.015]]);
  pottery('hotel-coffee-herb-bowl', -.19, .21, [[0,0],[.065,0],[.091,.05],[.086,.054],[.063,.02],[0,.02]]);
  for (let i = 0; i < 8; i++) {
    const leaf = new Mesh(new SphereGeometry(.028, 6, 5), herbs);
    leaf.scale.y = .52;
    leaf.position.set(-.19 + Math.sin(i * 2.4) * .05, top + .067, .21 + Math.cos(i * 2.4) * .048);
    table.add(leaf);
  }
  const prop = new Group();
  prop.name = 'hotel-coffee-bong';
  prop.position.set(-.24, top + .023, -.43);
  const body = new Mesh(new LatheGeometry([
    [0,0],[.089,0],[.11,.02],[.112,.108],[.092,.16],[.053,.205],[.047,.34],
    [.062,.362],[.061,.378],[.043,.376],[.037,.342],[.042,.204],[.081,.154],[.099,.099],[.098,.025],[0,.025],
  ].map(([r, y]) => new Vector2(r, y)), 22), glass);
  const liquid = new Mesh(new CylinderGeometry(.101, .095, .068, 18), water);
  liquid.position.y = .065;
  const rim = new Mesh(new CylinderGeometry(.058, .058, .015, 16, 1, true), bronze);
  rim.position.y = .371;
  const stem = new Mesh(new CylinderGeometry(.014, .014, .147, 9), bronze);
  stem.position.set(.087,.133,0);
  stem.rotation.z = -.89;
  const cup = new Mesh(new CylinderGeometry(.035, .014, .045, 10, 1, true), ceramic);
  cup.position.set(.148,.181,0);
  for (const part of [body, liquid, rim, stem, cup]) part.userData.animatedProp = true;
  prop.add(body, liquid, rim, stem, cup);

  const smoke = new Group();
  smoke.name = 'hotel-coffee-smoke';
  smoke.visible = false;
  for (let i = 0; i < 3; i++) {
    const puff = new Mesh(new SphereGeometry(.078, 8, 6), new MeshBasicMaterial({
      color: '#ddd5c5', transparent: true, opacity: .23, depthWrite: false,
    }));
    puff.position.set(Math.sin(i * 2.4) * .045, .38 + i * .12, .02);
    smoke.add(puff);
  }
  prop.add(smoke);
  table.add(prop);
  return table;
}

export class HotelCoffeeUse {
  private readonly base: Vector3;
  private readonly target = new Vector3();
  private readonly world = new Vector3();
  private elapsed = 0;
  private user?: 'player' | 'guest';

  constructor(private readonly prop: Group) {
    this.base = prop.position.clone();
  }

  get active(): boolean { return Boolean(this.user); }
  get actor(): 'player' | 'guest' | undefined { return this.user; }

  begin(actor: 'player' | 'guest'): boolean {
    if (this.user) return false;
    this.user = actor;
    this.elapsed = 0;
    return true;
  }

  cancel(): void {
    this.user = undefined;
    this.prop.position.copy(this.base);
    const smoke = this.prop.getObjectByName('hotel-coffee-smoke');
    if (smoke) smoke.visible = false;
  }

  update(delta: number, target?: Vector3): Vector3 | undefined {
    if (!this.user || !this.prop.parent) return;
    this.elapsed += delta;
    if (!target || this.elapsed > 2.65) {
      this.cancel();
      return;
    }
    const t = this.elapsed;
    const progress = t < .82 ? t / .82 : t < 1.83 ? 1 : Math.max(0, (2.65 - t) / .82);
    const weight = progress * progress * (3 - 2 * progress);
    this.prop.position.copy(this.base).lerp(this.prop.parent.worldToLocal(this.target.copy(target)), weight);
    this.prop.position.y += Math.sin(weight * Math.PI) * .13;
    const smoke = this.prop.getObjectByName('hotel-coffee-smoke');
    if (smoke) {
      smoke.visible = t > .93 && t < 2.12;
      smoke.position.y = Math.max(0, (t - .93) * .24);
    }
    this.prop.getWorldPosition(this.world);
    this.world.y += .10;
    return this.world;
  }
}
