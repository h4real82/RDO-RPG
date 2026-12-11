import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PlaneGeometry, Shape, ShapeGeometry, SphereGeometry,
} from 'three';

export function createHotelUpperFixture(kind: string, width: number, depth: number): Group | undefined {
  if (!['hotel-bath-tiles', 'hotel-mirror', 'hotel-whirlpool', 'hotel-toilet', 'hotel-tv', 'hotel-six-sofa'].includes(kind)) return;
  const group = new Group();
  const wood = new MeshStandardMaterial({ color: '#795037', roughness: .81 });
  wood.userData.interiorRole = 'furnitureWood';
  const porcelain = new MeshStandardMaterial({ color: '#e6dac1', roughness: .34 });
  const iron = new MeshStandardMaterial({ color: '#2e2825', roughness: .68, metalness: .4 });
  const bronze = new MeshStandardMaterial({ color: '#b18a4b', roughness: .43, metalness: .55 });
  const box = (name: string, w: number, h: number, d: number, x: number, y: number, z: number, material = wood) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  if (kind === 'hotel-bath-tiles') {
    const grout = new MeshStandardMaterial({ color: '#9a8e7f', roughness: .97 });
    const tiles = ['#d6c8ac', '#c6b598', '#b4b4a1'].map(color => new MeshStandardMaterial({ color, roughness: .62 }));
    box('bathroom-grout', width, .018, depth, 0, .011, 0, grout);
    const cols = Math.ceil(width / .49), rows = Math.ceil(depth / .49);
    const stepX = width / cols, stepZ = depth / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        box('bathroom-tile', stepX - .012, .016, stepZ - .012,
          -width / 2 + (col + .5) * stepX, .025, -depth / 2 + (row + .5) * stepZ,
          tiles[(row + col) % tiles.length]);
      }
    }
  } else if (kind === 'hotel-mirror') {
    box('mirror-frame', .78, .87, .10, 0, 0, 0, wood);
    box('mirror-brass-inset', .69, .78, .028, 0, 0, .058, bronze);
    box('mirror-glass', .63, .72, .012, 0, 0, .077,
      new MeshPhysicalMaterial({ color: '#aab8b4', roughness: .11, metalness: .67, clearcoat: .85 }));
  } else if (kind === 'hotel-whirlpool') {
    const water = new MeshPhysicalMaterial({ color: '#699d9b', roughness: .24, metalness: .1, transparent: true,
      opacity: .78, depthWrite: false, clearcoat: 1 });
    const shell = new Shape(), cavity = new Shape();
    shell.absellipse(0, 0, width * .5, depth * .5, 0, Math.PI * 2, false, 0);
    cavity.absellipse(0, 0, width * .423, depth * .418, 0, Math.PI * 2, true, 0);
    shell.holes.push(cavity);
    const rim = new Mesh(new ShapeGeometry(shell, 28), porcelain);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = .67;
    group.add(rim);
    const base = new Mesh(new CylinderGeometry(1, .88, .65, 36, 1, true), wood);
    base.scale.set(width * .49, 1, depth * .49);
    base.position.y = .327;
    group.add(base);
    const pool = new Mesh(new CylinderGeometry(1, 1, .025, 36), water);
    pool.scale.set(width * .427, 1, depth * .422);
    pool.position.y = .526;
    pool.name = 'hotel-whirlpool-water';
    group.add(pool);
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const seat = new Mesh(new SphereGeometry(1, 10, 7), porcelain);
      seat.position.set(Math.cos(angle) * width * .33, .325, Math.sin(angle) * depth * .32);
      seat.scale.set(.25, .10, .23);
      group.add(seat);
      const jet = new Mesh(new SphereGeometry(.043, 10, 8), bronze);
      jet.position.set(Math.cos(angle) * width * .423, .60, Math.sin(angle) * depth * .42);
      group.add(jet);
    }
    box('whirlpool-step', .78, .24, .36, width * .48, .12, .0, wood);
  } else if (kind === 'hotel-toilet') {
    const bowl = new Mesh(new SphereGeometry(1, 16, 11), porcelain);
    bowl.scale.set(.28, .23, .35);
    bowl.position.set(0, .30, .045);
    group.add(bowl);
    const seat = new Mesh(new CylinderGeometry(.25, .24, .059, 24), porcelain);
    seat.scale.z = 1.2;
    seat.position.set(0, .482, .073);
    group.add(seat);
    box('toilet-tank', .45, .36, .19, 0, .72, -.21, porcelain);
    box('toilet-flush', .085, .028, .025, .12, .826, -.106, bronze);
  } else if (kind === 'hotel-tv') {
    const w = 2.17, h = 1.22;
    box('tv-frame', w, h, .07, 0, h / 2 + .15, 0, iron);
    box('tv-stand', .65, .10, .30, 0, .05, 0, iron);
    box('tv-foot', .1, .15, .075, 0, .15, 0, iron);
    const panel = new Mesh(new PlaneGeometry(w - .08, h - .08),
      new MeshBasicMaterial({ color: '#181b20' }));
    panel.name = 'hotel-tv-screen';
    panel.position.set(0, h / 2 + .15, .04);
    group.add(panel);
    const broadcast = new Group();
    broadcast.name = 'hotel-tv-broadcast';
    broadcast.position.set(0, .15, .045);
    const backdrop = new Mesh(new PlaneGeometry(w - .085, h - .085),
      new MeshBasicMaterial({ color: '#d79767' }));
    backdrop.position.y = h / 2;
    broadcast.add(backdrop);
    const sun = new Mesh(new SphereGeometry(.13, 14, 10), new MeshBasicMaterial({ color: '#ffd6a1' }));
    sun.position.set(-.54,.76,.02);
    sun.scale.z = .02;
    broadcast.add(sun);
    for (const [index, color] of ['#534456', '#8a5d50', '#4c343a'].entries()) {
      const hill = new Mesh(new SphereGeometry(1, 14, 10), new MeshBasicMaterial({ color }));
      hill.position.set(.53 - index * .46, .22 - index * .028, .02 + index * .01);
      hill.scale.set(.48 + index * .12, .13 + index * .11, .006);
      broadcast.add(hill);
    }
    broadcast.visible = false;
    group.add(broadcast);
  } else if (kind === 'hotel-six-sofa') {
    const cloth = new MeshStandardMaterial({ color: '#5d524b', roughness: .97 });
    const padded = new MeshStandardMaterial({ color: '#7e6858', roughness: .92 });
    box('lounge-sofa-plinth', width, .19, depth, 0, .15, 0, wood);
    box('lounge-sofa-back', width, .66, .22, 0, .68, -depth / 2 + .125, cloth);
    for (const side of [-1, 1]) box('lounge-sofa-arm', .15, .33, depth, side * (width / 2 - .073), .49, 0, cloth);
    const step = (width - .34) / 6;
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * step;
      box('lounge-sofa-cushion', step - .016, .18, depth * .77, x, .44, .063, padded);
      box('lounge-sofa-backrest', step - .016, .43, .14, x, .75, -depth * .29, padded);
    }
  }
  return group;
}
