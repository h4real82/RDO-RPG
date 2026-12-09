import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, Box3, LoopOnce, Vector3 } from '../../apps/client/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../../apps/client/node_modules/three/examples/jsm/loaders/GLTFLoader.js';

const asset = process.argv[2] ?? new URL('../../data/runtime/player-models/horses/horse-04/model.glb', import.meta.url);
const bytes = await readFile(asset);
// Skin and mixer measurements use no texture pixels. The loader still needs a bitmap handle.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
const mesh = scene.getObjectByProperty('isSkinnedMesh', true);
assert.ok(mesh, 'Expected a skinned Shire mesh');
scene.updateMatrixWorld(true);
const rest = new Box3().setFromObject(scene);
const scale = 2.05 / rest.getSize(new Vector3()).y;
const mixer = new AnimationMixer(scene);
const measurements = {};
for (const clip of animations) {
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play();
  action.paused = true;
  const lowest = [];
  const sampleCount = Math.ceil(clip.duration * 96);
  for (let frame = 0; frame <= sampleCount; frame++) {
    action.time = clip.duration * frame / sampleCount;
    mixer.update(0);
    scene.updateMatrixWorld(true);
    mesh.computeBoundingBox();
    lowest.push((mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld).min.y - rest.min.y) * scale);
  }
  measurements[clip.name] = { samples: lowest.length, minimumM: Math.min(...lowest), maximumM: Math.max(...lowest) };
  action.stop();
}
console.log(JSON.stringify(measurements, null, 2));
assert.deepEqual(Object.keys(measurements).sort(),
  ['Canter', 'Dismount', 'Gallop', 'Idle', 'Mount', 'Paw', 'Tail', 'Trot', 'Walk', 'Waste']);
for (const [name, { minimumM }] of Object.entries(measurements)) {
  assert.ok(minimumM >= -.015, `${name}: skin penetrates its standing plane by ${(-minimumM).toFixed(3)} m`);
}
