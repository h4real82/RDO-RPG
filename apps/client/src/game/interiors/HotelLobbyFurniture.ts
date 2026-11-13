import {
  BoxGeometry, CylinderGeometry, DataTexture, Group, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PointLight, Shape, ShapeGeometry, SphereGeometry,
} from 'three';

function surfaceGrain(kind: 'stone' | 'fur'): DataTexture {
  const size = 128;
  const colors = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = ((x * 67 + y * 29 + x * y * 3) % 37) - 18;
      const streak = kind === 'fur' ? Math.sin(x * 1.7 + Math.sin(y * .13)) * 28 : Math.sin(x * .16 + y * .12) * 14;
      const offset = (y * size + x) * 4;
      colors[offset] = colors[offset + 1] = colors[offset + 2] = 186 + grain + streak;
      colors[offset + 3] = 255;
    }
  }
  const map = new DataTexture(colors, size, size);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function createHotelHearth(): Group {
  const hearth = new Group();
  const grain = surfaceGrain('stone');
  const stone = ['#b6a28a', '#938577', '#81776d', '#c6b39a'].map(color =>
    new MeshStandardMaterial({ color, map: grain, roughness: 1 }));
  stone[0].userData.ownedColorMap = true;
  const soot = new MeshStandardMaterial({ color: '#2c2320', roughness: 1 });
  const timber = new MeshStandardMaterial({ color: '#4e3427', roughness: .84 });
  timber.userData.interiorRole = 'furnitureWood';
  const coal = new MeshStandardMaterial({ color: '#6b321d', emissive: '#d2490b', emissiveIntensity: .5 });
  const box = (name: string, w: number, h: number, d: number, x: number, y: number, z: number, material: MeshStandardMaterial) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    hearth.add(mesh);
  };
  box('hearthstone', 1.76, .15, .66, 0, .075, 0, stone[1]);
  box('firebox-back', 1.12, 1.03, .09, 0, .67, -.255, soot);
  box('mantel', 1.78, .145, .58, 0, 1.32, -.02, timber);
  box('flue-back', 1.57, 1.07, .14, 0, 1.91, -.23, stone[2]);

  const rockShape = new IcosahedronGeometry(1, 1);
  const rock = (x: number, y: number, z: number, w: number, h: number, d: number, index: number) => {
    const mesh = new Mesh(rockShape, stone[index % stone.length]);
    mesh.name = 'hearth-fieldstone';
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.set(index * .16, index * .72, index * .23);
    hearth.add(mesh);
  };
  for (let course = 0; course < 4; course++) {
    for (const side of [-1, 1]) {
      rock(side * (.66 + Math.sin(course * 4) * .035), .26 + course * .265, -.03,
        .235, .16, .29, course + Number(side > 0));
    }
  }
  for (let i = 0; i < 5; i++) {
    rock((i - 2) * .283, 1.13 + Math.sin(i * 1.3) * .06, .09, .187, .16, .236, i);
  }
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      rock((col - 1.5) * .37 + Math.sin(row * 3 + col) * .047, 1.55 + row * .285, -.04,
        .228, .165, .2, row * 4 + col + 1);
    }
  }
  const logGeometry = new CylinderGeometry(.062, .073, .67, 9);
  for (const [index, z] of [-.12, .015, .126].entries()) {
    const log = new Mesh(logGeometry, timber);
    log.position.set(index * .045 - .04, .225 + (index % 2) * .061, z);
    log.rotation.set(0, index * .25, Math.PI / 2);
    hearth.add(log);
  }
  box('glowing-embers', .54, .035, .19, 0, .168, .005, coal);
  const fire = new Group();
  fire.name = 'hotel-firelight';
  fire.position.set(0, .27, .026);
  for (const [index, x] of [-.19, -.06, .068, .192].entries()) {
    const flame = new Mesh(new SphereGeometry(1, 9, 8), new MeshBasicMaterial({
      color: index % 2 ? '#ffc551' : '#e76c26', transparent: true, opacity: .82, depthWrite: false,
    }));
    flame.position.set(x, .11, .013);
    flame.scale.set(.078, .16 + (index % 2) * .083, .065);
    fire.add(flame);
  }
  const light = new PointLight('#ff9b49', 11, 4.8);
  light.position.set(0, .56, .24);
  hearth.add(fire, light);
  light.name = 'hotel-hearth-light';
  return hearth;
}

export function createLionHide(): Group {
  const rug = new Group();
  const tawny = new MeshStandardMaterial({ color: '#c78a4f', roughness: 1, map: surfaceGrain('fur') });
  tawny.userData.ownedColorMap = true;
  const mane = new MeshStandardMaterial({ color: '#654022', roughness: 1 });
  const muzzle = new MeshStandardMaterial({ color: '#d8ad74', roughness: 1 });
  const dark = new MeshStandardMaterial({ color: '#382820', roughness: .88 });
  const outline = new Shape();
  const points = [[-.15,-1.35],[-.24,-.81],[-.56,-.86],[-.67,-.53],[-.32,-.31],[-.39,.21],
    [-.68,.5],[-.6,.83],[-.25,.69],[0,.89],[.25,.69],[.6,.83],[.68,.5],[.39,.21],
    [.32,-.31],[.67,-.53],[.56,-.86],[.24,-.81],[.15,-1.35]];
  const last = points[points.length - 1];
  outline.moveTo((last[0] + points[0][0]) / 2, -(last[1] + points[0][1]) / 2);
  points.forEach(([x, z], index) => {
    const [nextX, nextZ] = points[(index + 1) % points.length];
    outline.quadraticCurveTo(x, -z, (x + nextX) / 2, -(z + nextZ) / 2);
  });
  const hideGeometry = new ShapeGeometry(outline);
  const position = hideGeometry.attributes.position;
  const uv = hideGeometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + .68) / 1.36, (position.getY(i) + .89) / 2.24);
  const hide = new Mesh(hideGeometry, tawny);
  hide.rotation.x = -Math.PI / 2;
  hide.position.y = .018;
  rug.add(hide);
  const oval = (material: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const part = new Mesh(new SphereGeometry(1, 10, 8), material);
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    rug.add(part);
  };
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    oval(mane, Math.sin(angle) * .23, .095, .91 + Math.cos(angle) * .19, .105, .081, .11);
  }
  oval(tawny, 0, .144, .95, .21, .136, .221);
  for (const x of [-.137, .137]) {
    oval(tawny, x, .222, .863, .063, .061, .06);
    oval(muzzle, x * .44, .096, 1.09, .081, .061, .097);
    oval(dark, x * .64, .181, 1.074, .022, .016, .012);
  }
  oval(dark, 0, .128, 1.175, .053, .032, .032);
  return rug;
}
