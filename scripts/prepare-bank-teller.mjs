import { copyFile, mkdir, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const require = createRequire(await realpath(new URL('node_modules/@gltf-transform/cli/package.json', root)));
const { NodeIO } = require('@gltf-transform/core');
const { prune } = require('@gltf-transform/functions');
const { Matrix4, Vector3 } = createRequire(new URL('apps/client/package.json', root))('three');
const io = new NodeIO();
const input = new URL('data/runtime/valentine/local-preview/textured-runtime/models/valentine/val_bank_main_shell.glb', root);
const output = new URL('data/runtime/valentine/verified-scene/interiors/bank/', root);
const document = await io.read(fileURLToPath(input));
const origin = new Vector3(-306.42632559, 119.451919, -771.189722);
const bankOrigin = new Vector3(-306.4235, 117.77, -771.1453);
const roomFrame = new Matrix4().makeRotationY(-Math.PI / 18);
const offset = origin.sub(bankOrigin).applyMatrix4(roomFrame);
const rootScene = document.getRoot().listScenes()[0];
const buffer = document.getRoot().listBuffers()[0];
const originalNodes = document.getRoot().listNodes();
const originalMeshes = document.getRoot().listMeshes();
const meshes = originalNodes.filter(node => /^geometry1[34]__/.test(node.getName()));
if (meshes.length !== 2) throw new Error('Bank teller materials missing from the original shell.');
for (const node of rootScene.listChildren()) rootScene.removeChild(node);
const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
const vertex = new Vector3(), data = [];
let triangles = 0;

for (const node of meshes) {
  const matrix = roomFrame.clone().multiply(new Matrix4().fromArray(node.getWorldMatrix()));
  const mesh = document.createMesh(node.getName().split('__')[0]);
  for (const primitive of node.getMesh().listPrimitives()) {
    const positions = primitive.getAttribute('POSITION'), indices = primitive.getIndices();
    if (!positions || !indices) throw new Error('Original teller primitive has no indexed positions.');
    const nextIndices = [], vertices = new Map();
    for (let i = 0; i < indices.getCount(); i += 3) {
      const face = [indices.getScalar(i), indices.getScalar(i + 1), indices.getScalar(i + 2)];
      if (!face.every(index => {
        positions.getElement(index, data);
        vertex.fromArray(data).applyMatrix4(matrix).add(offset);
        // Straight teller run facing the front lobby. Adjacent window/door trim stays in the source.
        return vertex.x >= -4.98 && vertex.x <= 1.07 && vertex.z >= -4.77 && vertex.z <= -3.99
          && vertex.y >= -.09 && vertex.y <= 2.7;
      })) continue;
      triangles++;
      for (const index of face) {
        if (!vertices.has(index)) vertices.set(index, vertices.size);
        nextIndices.push(vertices.get(index));
      }
    }
    if (!nextIndices.length) continue;
    const piece = document.createPrimitive().setMaterial(primitive.getMaterial());
    piece.setIndices(document.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(Uint16Array.from(nextIndices)));
    for (const semantic of primitive.listSemantics()) {
      const source = primitive.getAttribute(semantic), length = source.getElementSize();
      const values = new Float32Array(vertices.size * length);
      for (const [oldIndex, newIndex] of vertices) {
        source.getElement(oldIndex, data);
        if (semantic === 'POSITION') {
          vertex.fromArray(data).applyMatrix4(matrix).add(offset);
          min.min(vertex);
          max.max(vertex);
          vertex.toArray(data);
        } else if (semantic === 'NORMAL') vertex.fromArray(data).transformDirection(matrix).toArray(data);
        values.set(data.slice(0, length), newIndex * length);
      }
      piece.setAttribute(semantic, document.createAccessor().setType(source.getType()).setBuffer(buffer).setArray(values));
    }
    mesh.addPrimitive(piece);
  }
  rootScene.addChild(document.createNode(mesh.getName()).setMesh(mesh));
}
if (triangles < 800) throw new Error('The source teller bounds changed.');
for (const node of originalNodes) node.dispose();
for (const mesh of originalMeshes) mesh.dispose();
await document.transform(prune());
await mkdir(output, { recursive: true });
await io.write(resolve(fileURLToPath(output), 'teller.glb'), document);
for (const file of ['val_fl_banktile01_ab.png', 'val_fl_bankwood02_ab.png', 'val_iw_bankwall01_ab.png']) {
  await copyFile(new URL('data/raw/textures/' + file, root), new URL(file, output));
}
console.log(JSON.stringify({ triangles, min: min.toArray(), max: max.toArray() }));
