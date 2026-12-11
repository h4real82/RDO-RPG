import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry } from 'three';

export function createHotelWindow(width: number, height: number): Group {
  const window = new Group();
  const frame = new MeshStandardMaterial({ color: '#7d5336', roughness: .82 });
  frame.userData.interiorRole = 'furnitureWood';
  const pane = new MeshPhysicalMaterial({
    color: '#9db8ba', roughness: .2, transparent: true, opacity: .31, depthWrite: false,
  });
  const board = (name: string, w: number, h: number, depth: number, x: number, y: number, z: number, material = frame) => {
    const mesh = new Mesh(new BoxGeometry(w, h, depth), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    window.add(mesh);
  };
  board('window-glazing', width - .12, height - .12, .027, 0, 0, 0, pane);
  for (const side of [-1, 1]) {
    board('window-jamb', .085, height + .105, .18, side * width / 2, 0, 0);
    board('window-rail', width + .16, .095, .18, 0, side * height / 2, 0);
  }
  for (const x of [-width / 6, width / 6]) board('window-mullion', .045, height, .10, x, 0, 0);
  board('window-middle-rail', width, .061, .12, 0, -.065, 0);
  board('window-sill', width + .25, .09, .32, 0, -height / 2 - .055, .045);
  return window;
}

type Trophy = 'tiger' | 'unicorn' | 'elk' | 'outlaw';

export function createHotelTrophy(kind: Trophy): Group {
  const trophy = new Group();
  const wood = new MeshStandardMaterial({ color: '#65432d', roughness: .78 });
  wood.userData.interiorRole = 'furnitureWood';
  const warm = new MeshStandardMaterial({
    color: kind === 'tiger' ? '#c28243' : kind === 'unicorn' ? '#ded5c4' : kind === 'outlaw' ? '#c58d68' : '#826344',
    roughness: .93,
  });
  const pale = new MeshStandardMaterial({ color: '#e4c9a4', roughness: .81 });
  const dark = new MeshStandardMaterial({ color: '#332723', roughness: .86 });
  const horn = new MeshStandardMaterial({ color: '#c1a278', roughness: .7 });
  const plaque = new Mesh(new CylinderGeometry(.34, .36, .088, 10), wood);
  plaque.rotation.x = Math.PI / 2;
  plaque.scale.z = 1.16;
  trophy.add(plaque);
  const sphere = new SphereGeometry(1, 13, 9);
  const oval = (material: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const object = new Mesh(sphere, material);
    object.position.set(x, y, z);
    object.scale.set(w, h, d);
    trophy.add(object);
    return object;
  };
  const face = kind === 'elk' || kind === 'unicorn' ? .25 : .19;
  oval(warm, 0, .02, .15, kind === 'tiger' ? .235 : .172, face, .18);
  for (const side of [-1, 1]) {
    const x = .1 * side;
    oval(warm, side * .155, .17, .142, .077, kind === 'elk' || kind === 'unicorn' ? .115 : .081, .055)
      .rotation.z = side * -.36;
    oval(kind === 'outlaw' ? pale : dark, x, .072, .294, kind === 'outlaw' ? .034 : .022, .027, .022);
    if (kind === 'outlaw') oval(dark, x * .83, .076 + side * .012, .313, .013, .015, .008);
  }
  oval(pale, 0, kind === 'outlaw' ? -.10 : -.087, .309, kind === 'tiger' ? .149 : .106, .087, .105);
  if (kind === 'outlaw') {
    oval(dark, 0, -.081, .367, .093, .044, .017).rotation.z = -.11;
    oval(pale, 0, -.065, .382, .073, .012, .009);
    const brim = new Mesh(new CylinderGeometry(.239, .245, .039, 18), dark);
    brim.position.set(0, .194, .15);
    trophy.add(brim);
    oval(dark, 0, .25, .14, .149, .101, .145);
  } else {
    oval(dark, 0, -.057, .398, .062, .034, .027);
  }
  if (kind === 'tiger') {
    for (const side of [-1, 1]) {
      for (let stripe = 0; stripe < 3; stripe++) {
        oval(dark, side * (.183 - stripe * .021), .123 - stripe * .077, .258, .055, .011, .034)
          .rotation.z = side * -.39;
      }
    }
  }
  if (kind === 'unicorn') {
    const spiral = new Mesh(new ConeGeometry(.041, .32, 9), horn);
    spiral.position.set(0, .30, .26);
    spiral.rotation.x = .33;
    trophy.add(spiral);
    for (let i = 0; i < 5; i++) oval(pale, -.105 + Math.sin(i) * .036, .178 - i * .081, .113, .11, .1, .083);
  }
  if (kind === 'elk') {
    for (const side of [-1, 1]) {
      const antler = new Mesh(new CylinderGeometry(.014, .042, .43, 7), horn);
      antler.position.set(side * .199, .367, .12);
      antler.rotation.z = -side * .55;
      trophy.add(antler);
      for (let branch = 0; branch < 3; branch++) {
        const tine = new Mesh(new CylinderGeometry(.005, .018, .17, 7), horn);
        tine.position.set(side * (.18 + branch * .044), .34 + branch * .073, .151);
        tine.rotation.z = side * (.44 + branch * .13);
        trophy.add(tine);
      }
    }
  }
  return trophy;
}
