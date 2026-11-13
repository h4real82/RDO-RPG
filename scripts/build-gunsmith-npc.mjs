import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [origin, output, role = 'gunsmith'] = process.argv.slice(2);
if (!origin || !output || !['gunsmith', 'hotel-clerk'].includes(role)) {
  throw new Error('Usage: node scripts/build-gunsmith-npc.mjs <local Vite origin> <output.glb> [gunsmith|hotel-clerk]');
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route('**/gunsmith-npc-export', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Arthur Gunsmith GLB export</title>',
  }));
  await page.goto(new URL('/gunsmith-npc-export', origin).href);
  const bytes = await page.evaluate(async (role) => {
    const clerk = role === 'hotel-clerk';
    const T = await import('/node_modules/three/build/three.module.js');
    const { mergeGeometries } = await import('/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js');
    const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
    const root = new T.Group();
    root.name = clerk ? 'saints-hotel-clerk' : 'arthur-gunsmith';
    const bones = [];
    const pieces = [];
    const bone = (parent, name, x, y, z) => {
      const joint = new T.Bone();
      joint.name = name;
      joint.position.set(x, y, z);
      parent.add(joint);
      bones.push(joint);
      return joint;
    };
    const pelvis = bone(root, 'pelvis', 0, .86, 0);
    const chest = bone(pelvis, 'chest', 0, .22, 0);
    const head = bone(chest, clerk ? 'clerk-neck' : 'head', 0, .40, 0);
    const arms = [-1, 1].map((side, index) => {
      const label = index ? 'left' : 'right';
      const upper = bone(chest, clerk ? `clerk-${label}-shoulder` : `upper-arm-${label}`, side * .208, .285, 0);
      const elbow = bone(upper, clerk ? `clerk-${label}-elbow` : `elbow-${label}`, side * .044, -.272, .018);
      const wrist = bone(elbow, index ? 'wrist-left' : 'wrist-right', side * .012, -.229, .008);
      return { side, upper, elbow, wrist };
    });
    const legs = [-1, 1].map((side, index) => {
      const thigh = bone(pelvis, index ? 'thigh-left' : 'thigh-right', side * .102, 0, 0);
      const calf = bone(thigh, index ? 'calf-left' : 'calf-right', 0, -.405, .012);
      const foot = bone(calf, index ? 'foot-left' : 'foot-right', 0, -.358, -.019);
      return { thigh, calf, foot };
    });
    root.updateMatrixWorld(true);

    const piece = (joint, geometry, color, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const part = geometry.index ? geometry.toNonIndexed() : geometry;
      const tint = new T.Color(color);
      const positions = part.attributes.position;
      const colors = new Float32Array(positions.count * 3);
      const indices = new Uint16Array(positions.count * 4);
      const weights = new Float32Array(positions.count * 4);
      const jointIndex = bones.indexOf(joint);
      for (let i = 0; i < positions.count; i++) {
        const variation = .87 + .15 * (Math.sin(positions.getY(i) * 17 + positions.getX(i) * 11) + 1) / 2;
        colors.set([tint.r * variation, tint.g * variation, tint.b * variation], i * 3);
        indices[i * 4] = jointIndex;
        weights[i * 4] = 1;
      }
      part.scale(sx, sy, sz).translate(x, y, z).applyMatrix4(joint.matrixWorld);
      part.setAttribute('color', new T.BufferAttribute(colors, 3));
      part.setAttribute('skinIndex', new T.BufferAttribute(indices, 4));
      part.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
      pieces.push(part);
    };
    const oval = (joint, color, x, y, z, w, h, d) =>
      piece(joint, new T.SphereGeometry(1, 16, 10), color, x, y, z, w, h, d);
    const taper = (joint, color, x, y, z, top, bottom, height, depth = 1) =>
      piece(joint, new T.CylinderGeometry(top, bottom, height, 16), color, x, y, z, 1, 1, depth);
    const panel = (joint, color, x, y, z, w, h, d) =>
      piece(joint, new T.BoxGeometry(w, h, d), color, x, y, z);

    const denim = clerk ? '#292326' : '#323b44';
    const linen = clerk ? '#e9dfca' : '#948a6b';
    const apron = clerk ? '#243940' : '#5b3a28';
    const leather = '#261d17', brass = '#c6a462';
    const skin = clerk ? '#c89c7c' : '#b78967';
    const hair = clerk ? '#3c241e' : '#514138', grey = clerk ? '#644b3a' : '#8d8378';
    oval(pelvis, denim, 0, -.012, 0, .18, .134, .12);
    taper(chest, linen, 0, .094, 0, .207, .169, .39, .63);
    if (clerk) {
      taper(chest, apron, 0, .074, .01, .191, .173, .36, .68);
      panel(chest, linen, 0, .223, .132, .079, .143, .026);
      panel(chest, '#674038', 0, .281, .149, .13, .042, .028);
      for (const y of [-.04, .027, .094, .161]) oval(chest, brass, 0, y, .143, .012, .012, .009);
      panel(chest, '#354d50', .122, .024, .126, .099, .03, .029);
      const chain = new T.TorusGeometry(.071, .0055, 6, 16, Math.PI);
      chain.rotateZ(Math.PI);
      piece(chest, chain, brass, .071, .032, .145, 1, .63, 1);
      oval(chest, brass, .129, -.008, .148, .027, .030, .009);
    } else {
      taper(chest, apron, 0, .006, .078, .153, .172, .46, .38);
      panel(chest, '#765037', 0, -.116, .151, .32, .04, .023);
      panel(chest, '#704b35', .071, .018, .15, .123, .085, .029);
      panel(chest, brass, -.128, .236, .126, .028, .036, .018);
      panel(chest, brass, .128, .236, .126, .028, .036, .018);
      for (const x of [-.127, .127]) panel(chest, apron, x, .227, .095, .039, .167, .06);
      taper(chest, '#67463b', 0, .309, .019, .097, .091, .057, .75);
      oval(chest, '#6b473b', -.037, .294, .091, .052, .037, .025);
    }

    taper(head, skin, 0, -.048, 0, .067, .075, .13, .92);
    oval(head, skin, 0, .092, 0, .102, .129, .095);
    oval(head, skin, 0, .048, .047, .087, .080, .071);
    for (const x of [-.101, .101]) oval(head, skin, x, .079, .003, .022, .038, .023);
    oval(head, hair, 0, .161, -.018, .103, .077, .093);
    for (const x of [-.085, .085]) oval(head, grey, x, .108, -.016, .027, .048, .061);
    oval(head, skin, 0, .083, .094, .022, .032, .032);
    oval(head, hair, 0, .042, .101, .056, .015, .023);
    if (!clerk) oval(head, grey, 0, .008, .052, .064, .039, .058);
    for (const x of [-.04, .04]) {
      oval(head, '#dfcdb4', x, .114, .084, .021, .01, .012);
      oval(head, '#46342b', x, .114, .095, .009, .009, .004);
      oval(head, hair, x, .135, .084, .023, .009, .010);
    }

    for (const { side, upper, elbow, wrist } of arms) {
      oval(upper, linen, 0, -.05, 0, .075, .116, .075);
      taper(upper, linen, side * .022, -.152, .008, .069, .053, .239);
      taper(elbow, linen, 0, -.035, .006, .054, .048, .087);
      taper(elbow, skin, 0, -.126, .008, .049, .034, .183);
      oval(wrist, skin, 0, -.036, .019, .043, .065, .029);
      oval(wrist, skin, -side * .033, -.023, .027, .019, .04, .018);
    }
    for (const { thigh, calf, foot } of legs) {
      taper(thigh, denim, 0, -.189, 0, .095, .074, .432, .93);
      taper(calf, denim, 0, -.146, 0, .075, .061, .323, .94);
      taper(foot, leather, 0, .075, 0, .065, .070, .193, .97);
      oval(foot, leather, 0, -.022, .054, .074, .068, .151);
    }

    const geometry = mergeGeometries(pieces);
    const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .88 });
    const body = new T.SkinnedMesh(geometry, cloth);
    body.name = clerk ? 'hotel-clerk-skinned-body' : 'arthur-skinned-body';
    root.add(body);
    body.bind(new T.Skeleton(bones));

    const track = (joint, times, angles) => {
      const values = angles.flatMap(([x, y = 0, z = 0]) =>
        new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray());
      return new T.QuaternionKeyframeTrack(joint.name + '.quaternion', times, values);
    };
    const [{ upper, elbow, wrist }] = arms;
    const idle = new T.AnimationClip('Idle', 4, [
      track(chest, [0, 2, 4], [[0], [.026, .024], [0]]),
      track(head, [0, 2, 4], [[0], [-.025, -.072], [0]]),
      track(upper, [0, 2, 4], [[-.055], [-.073, 0, -.03], [-.055]]),
    ]);
    const greet = new T.AnimationClip('Greet', 1.3, [
      track(head, [0, .31, .65, 1.3], [[0], [.21], [-.06], [0]]),
      track(upper, [0, .38, .86, 1.3], [[0], [-.64, -.04, -.16], [-.38, 0, -.09], [0]]),
      track(elbow, [0, .38, 1.3], [[0], [-.54], [0]]),
    ]);
    const handover = new T.AnimationClip('Handover', 1.25, [
      track(chest, [0, .42, .8, 1.25], [[0], [.16, -.075], [.12], [0]]),
      track(head, [0, .48, 1.25], [[0], [.12], [0]]),
      track(upper, [0, .39, .78, 1.25], [[0], [-1.16, -.08, -.08], [-1.16, -.08, -.08], [0]]),
      track(elbow, [0, .39, .78, 1.25], [[0], [-.47], [-.42], [0]]),
      track(wrist, [0, .39, .78, 1.25], [[0], [-.13, .27], [-.08, .19], [0]]),
    ]);
    const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: clerk ? [] : [idle, greet, handover] });
    return [...new Uint8Array(glb)];
  }, role);
  await writeFile(output, Buffer.from(bytes));
  console.log(`Wrote ${bytes.length} bytes to ${output}`);
} finally {
  await browser.close();
}
