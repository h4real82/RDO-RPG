import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Offline thumbnail renderer for the saloon drink assets.
 *
 * The drink cards and the serving animation used to point at 15 byte-identical
 * placeholder PNGs. This dev-only entry renders each real Tripo drink model into
 * a transparent 256x320 frame so `scripts/render-drink-thumbs.mjs` can capture
 * genuine product shots for every bottle and glass.
 *
 * Not part of the production build; it exists only while thumbs are regenerated.
 */
const WIDTH = 256;
const HEIGHT = 320;

const host = document.getElementById('thumb');
const params = new URLSearchParams(location.search);
const model = params.get('model') ?? '';

if (!host) throw new Error('Missing thumbnail host.');
if (!model) throw new Error('Missing ?model= parameter.');

const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
host.append(renderer.domElement);

const scene = new Scene();
scene.add(new AmbientLight(0xffffff, 1.7));
const key = new DirectionalLight(0xfff3dd, 2.8);
key.position.set(2.4, 3.4, 2.6);
scene.add(key);
const fill = new DirectionalLight(0xbcd4ff, 1.2);
fill.position.set(-3, 1.6, -2.2);
scene.add(fill);
const rim = new DirectionalLight(0xffd9a0, 1.6);
rim.position.set(-1.4, 2.2, -3.2);
scene.add(rim);

const camera = new PerspectiveCamera(32, WIDTH / HEIGHT, 0.01, 100);
camera.position.set(0, 0, 3);
camera.lookAt(0, 0, 0);

let frames = 0;

function render(): void {
  frames += 1;
  renderer.render(scene, camera);
  if (frames === 3) (window as unknown as { __thumbReady?: boolean }).__thumbReady = true;
  requestAnimationFrame(render);
}

new GLTFLoader().load(
  model,
  (gltf) => {
    const root = gltf.scene;
    scene.add(root);
    const bounds = new Box3().setFromObject(root);
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const radius = Math.max(size.x, size.y, size.z) || 1;
    root.position.sub(center);
    const fov = (32 * Math.PI) / 180;
    const distance = (radius / (2 * Math.tan(fov / 2))) * 1.45;
    camera.position.set(distance * 0.55, distance * 0.32, distance * 0.9);
    camera.lookAt(0, 0, 0);
    render();
  },
  undefined,
  (error) => {
    (window as unknown as { __thumbError?: string }).__thumbError = String(error);
    console.error('Could not load drink model', model, error);
  }
);
