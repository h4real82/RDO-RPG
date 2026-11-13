import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) {
  throw new Error('Usage: node scripts/render-gunsmith-weapon-previews.mjs <local Vite origin> <output directory>');
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route('**/gunsmith-weapon-preview', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Valentine Waffen-Katalog</title>',
  }));
  await page.goto(new URL('/gunsmith-weapon-preview', origin).href);
  for (const id of ['shotgun', 'semi_auto_pistol']) {
    const png = await page.evaluate(async (id) => {
      const T = await import('/node_modules/three/build/three.module.js');
      const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
      const { scene: source } = await new GLTFLoader().loadAsync('/runtime/tripo/weapons/' + id + '.glb');
      const meshes = [];
      source.traverse(object => { if (object.isMesh) meshes.push(object); });
      if (meshes.length !== 1) throw new Error(id + ': expected one original primitive');
      const mesh = meshes[0];
      const { index, attributes } = mesh.geometry;
      const { position } = attributes;

      // Weld positions for connectivity only. Preserve the original texture UVs.
      const parent = Int32Array.from({ length: position.count }, (_, i) => i);
      const root = i => {
        while (parent[i] !== i) {
          parent[i] = parent[parent[i]];
          i = parent[i];
        }
        return i;
      };
      const union = (a, b) => { parent[root(a)] = root(b); };
      const vertices = new Map();
      for (let i = 0; i < position.count; i++) {
        const positionKey = [position.getX(i), position.getY(i), position.getZ(i)]
          .map(value => Math.round(value * 10000)).join(',');
        const earlier = vertices.get(positionKey);
        if (earlier === undefined) vertices.set(positionKey, i);
        else union(i, earlier);
      }
      const indexAt = i => index ? index.getX(i) : i;
      const end = index?.count ?? position.count;
      for (let i = 0; i < end; i += 3) {
        union(indexAt(i), indexAt(i + 1));
        union(indexAt(i), indexAt(i + 2));
      }
      const sizes = new Map();
      for (let i = 0; i < position.count; i++) {
        const group = root(i);
        sizes.set(group, (sizes.get(group) ?? 0) + 1);
      }
      if (sizes.size !== 2) throw new Error(id + ': expected two reviewed components');
      const [weapon] = [...sizes].sort(([, a], [, b]) => b - a)[0];

      const selection = [];
      const bounds = new T.Box3();
      const vertex = new T.Vector3();
      for (let i = 0; i < end; i += 3) {
        const a = indexAt(i);
        if (root(a) !== weapon) continue;
        const triangle = [a, indexAt(i + 1), indexAt(i + 2)];
        selection.push(...triangle);
        for (const vertexIndex of triangle) {
          bounds.expandByPoint(vertex.fromBufferAttribute(position, vertexIndex));
        }
      }
      const isolated = mesh.geometry.clone();
      isolated.setIndex(selection);
      const preview = new T.Mesh(isolated, mesh.material);
      const center = bounds.getCenter(new T.Vector3());
      preview.position.copy(center).negate();

      const scene = new T.Scene();
      const key = new T.DirectionalLight('#ffe6c9', 2.4);
      key.position.set(1, 3, 4);
      const fill = new T.DirectionalLight('#afcaec', 1.5);
      fill.position.set(-3, .8, -1);
      scene.add(new T.HemisphereLight('#f5f1e8', '#776456', 2), key, fill, preview);
      const extent = bounds.getSize(new T.Vector3());
      const radius = Math.max(extent.x, extent.y, extent.z) * .62;
      const camera = new T.OrthographicCamera(-radius, radius, radius, -radius, .01, 10);
      camera.position.set(.15, .28, 2.6);
      camera.lookAt(0, 0, 0);
      const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(320, 320);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.render(scene, camera);
      const png = renderer.domElement.toDataURL('image/png');
      renderer.dispose();
      return png;
    }, id);
    const path = join(output, id + '.png');
    await writeFile(path, Buffer.from(png.split(',')[1], 'base64'));
    console.log('Rendered ' + path);
  }
} finally {
  await browser.close();
}
