import {
  BufferGeometry, CanvasTexture, Color, ConeGeometry, DoubleSide, EdgesGeometry, ExtrudeGeometry, Float32BufferAttribute, Group,
  IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Points, Shape, ShaderMaterial, Sprite, SpriteMaterial,
  SRGBColorSpace, Vector2, Vector3, WireframeGeometry, type Object3D,
} from 'three';
import type { TacticalAtlas } from '@rdo-rpg/world-contracts';
import type { RoadTarget } from '../player/RoadRecovery';
import { tacticalTerrainHeight, type resolveTacticalAtlas } from './TacticalAtlas';
import { edgeFragment, edgeVertex, particleFragment, particleVertex, proxyFragment, proxyVertex, terrainFragment, terrainVertex } from './shaders/TacticalShaders';

export type ResolvedAtlas = ReturnType<typeof resolveTacticalAtlas>;
type Terrain = TacticalAtlas['terrain'];
type XZ = readonly [number, number];
export const HIGHLIGHT_LAYER = 1;

export function makeTerrain(terrain: Terrain): Mesh {
  const { columns, rows, origin, step, heights, cellMask } = terrain;
  const vertices = new Float32Array(columns * rows * 3);
  const indices: number[] = [];
  heights.forEach((value, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    vertices.set([origin[0] + column * step, value ?? 0, origin[1] + row * step], index * 3);
    if (column < columns - 1 && row < rows - 1 && cellMask[row * (columns - 1) + column] === '1') {
      indices.push(index, index + columns, index + 1, index + 1, index + columns, index + columns + 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  const surface = new Mesh(geometry, new MeshBasicMaterial());
  surface.visible = false;
  return surface;
}

export function makeTerrainGrid(terrain: Terrain, radarRadius = { value: -1 }) {
  const { columns, rows, origin, step, heights, cellMask } = terrain;
  const origins: number[] = [];
  const corners: number[] = [];
  for (let cell = 0; cell < cellMask.length; cell++) {
    if (cellMask[cell] !== '1') continue;
    const column = cell % (columns - 1), row = Math.floor(cell / (columns - 1));
    const top = row * columns + column, bottom = top + columns;
    origins.push(origin[0] + column * step, origin[1] + row * step);
    corners.push(heights[top] ?? 0, heights[top + 1] ?? 0, heights[bottom] ?? 0, heights[bottom + 1] ?? 0);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, step, 0, 0, 0, 0, step, step, 0, step], 3));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  geometry.setAttribute('cellOrigin', new InstancedBufferAttribute(new Float32Array(origins), 2));
  geometry.setAttribute('cellHeights', new InstancedBufferAttribute(new Float32Array(corners), 4));
  geometry.instanceCount = origins.length / 2;
  const halfWidth = (columns - 1) * step / 2;
  const halfDepth = (rows - 1) * step / 2;
  const grid = new Mesh(geometry, new ShaderMaterial({
    vertexShader: terrainVertex,
    fragmentShader: terrainFragment,
    uniforms: {
      radarRadius,
      radarCentre: { value: new Vector2(origin[0] + halfWidth, origin[1] + halfDepth) },
      radarExtent: { value: Math.hypot(halfWidth, halfDepth) + 22 },
    },
  }));
  // The shared quad's bounds do not include the per-instance cell positions.
  grid.frustumCulled = false;
  return grid;
}

export function makeDataParticles(terrain: Terrain, particleClock: { value: number }): Points<BufferGeometry, ShaderMaterial> {
  const { columns, rows, origin, step } = terrain;
  const spacing = Math.max(19, step);
  const positions: number[] = [];
  const phases: number[] = [];
  // Keep the distribution stable whenever the same atlas is opened.
  let seed = 41;
  const sample = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let dz = 0; dz + spacing <= (rows - 1) * step; dz += spacing) {
    for (let dx = 0; dx + spacing <= (columns - 1) * step; dx += spacing) {
      const x = origin[0] + dx + sample() * spacing;
      const z = origin[1] + dz + sample() * spacing;
      const y = tacticalTerrainHeight(terrain, x, z);
      if (y == null) continue;
      positions.push(x, y, z);
      phases.push(sample());
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('phase', new Float32BufferAttribute(phases, 1));
  const particles = new Points(geometry, new ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    uniforms: { particleClock },
    transparent: true,
    depthWrite: false,
  }));
  // GPU animation raises points above the bounds computed from the terrain anchors.
  particles.frustumCulled = false;
  particles.renderOrder = -1;
  particles.visible = false;
  return particles;
}

function drape(vertices: number[], terrain: Terrain, [ax, az]: XZ, [bx, bz]: XZ, offset: number, width: number) {
  const length = Math.hypot(bx - ax, bz - az);
  if (!length) return;
  const count = Math.ceil(length / (terrain.step / 3));
  const nx = (az - bz) * width / (2 * length), nz = (bx - ax) * width / (2 * length);
  const at = (fraction: number, side: number) => {
    const x = ax + (bx - ax) * fraction + nx * side;
    const z = az + (bz - az) * fraction + nz * side;
    const y = tacticalTerrainHeight(terrain, x, z);
    return y == null ? undefined : [x, y + offset, z];
  };
  let left = at(0, -1), right = at(0, 1);
  for (let i = 1; i <= count; i++) {
    const nextLeft = at(i / count, -1), nextRight = at(i / count, 1);
    if (left && right && nextLeft && nextRight && at((i - .5) / count, 0)) {
      vertices.push(...left, ...nextLeft, ...right, ...right, ...nextLeft, ...nextRight);
    }
    left = nextLeft;
    right = nextRight;
  }
}

function strips(vertices: number[], color: number): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  return new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
}

export function makeRoads(terrain: Terrain, targets: readonly RoadTarget[]): Mesh {
  const vertices: number[] = [];
  let previous: RoadTarget | undefined;
  for (const point of targets) {
    if (previous?.source.traceId === point.source.traceId && previous.source.pointIndex + 1 === point.source.pointIndex) {
      drape(vertices, terrain, [previous.position.x, previous.position.z], [point.position.x, point.position.z], .22, 3.2);
    }
    previous = point;
  }
  return strips(vertices, 0xb5c4a0);
}

export function makeLabel(text: string, color: string, width: number, height: number): Sprite {
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = Math.round(canvas.height * width / height);
  const { width: textureWidth, height: textureHeight } = canvas;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#091823';
  ctx.fillRect(2, 5, textureWidth - 4, textureHeight - 10);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 7, textureWidth - 8, textureHeight - 14);
  ctx.fillStyle = color;
  ctx.font = 'bold 60px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, textureWidth / 2, textureHeight / 2, textureWidth - 26);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(width, height, 1);
  return sprite;
}

export function makeSectors(terrain: Terrain, sectors: ResolvedAtlas['sectors']): Group {
  const group = new Group();
  for (const { id, polygon } of sectors) {
    const vertices: number[] = [];
    let x = 0, z = 0;
    for (let index = 0; index < polygon.length; index++) {
      const current = polygon[index], next = polygon[(index + 1) % polygon.length];
      drape(vertices, terrain, current, next, .43, 1.18);
      x += current[0] / polygon.length;
      z += current[1] / polygon.length;
    }
    const edge = strips(vertices, 0x6abbd3);
    edge.layers.enable(HIGHLIGHT_LAYER);
    group.add(edge);
    const y = tacticalTerrainHeight(terrain, x, z);
    if (y != null) {
      const label = makeLabel(id, '#b9f4ff', 17, 15);
      label.position.set(x, y + 3, z);
      group.add(label);
    }
  }
  return group;
}

export function makeShadeTrees(trees: ResolvedAtlas['shadeTrees']) {
  if (!trees.length) return undefined;
  const solid = new IcosahedronGeometry(1);
  const wireframe = new WireframeGeometry(solid);
  solid.dispose();
  wireframe.computeBoundingBox();
  const unitExtent = wireframe.boundingBox!.getSize(new Vector3());
  const unit = wireframe.getAttribute('position');
  const vertices: number[] = [];
  for (const { trunkBase, crownMin, crownMax } of trees) {
    const min = new Vector3(...crownMin);
    const max = new Vector3(...crownMax);
    const center = min.clone().lerp(max, 0.5);
    const scale = max.sub(min).divide(unitExtent);
    vertices.push(...trunkBase, trunkBase[0], center.y, trunkBase[2]);
    for (let index = 0; index < unit.count; index++) {
      vertices.push(center.x + unit.getX(index) * scale.x, center.y + unit.getY(index) * scale.y,
        center.z + unit.getZ(index) * scale.z);
    }
  }
  wireframe.dispose();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  const lines = new LineSegments(geometry, new LineBasicMaterial({ color: 0x92e299 }));
  lines.name = 'Valentine shade trees';
  lines.visible = false;
  return lines;
}

export function makeProxies(atlas: ResolvedAtlas) {
  const group = new Group();
  const selectionMarkerLayer = new Group();
  selectionMarkerLayer.visible = false;
  const marker = new Mesh(new ConeGeometry(3.8, 8, 4).rotateZ(Math.PI).translate(0, 7, 0),
    new MeshBasicMaterial({ color: 0xffbd55, depthTest: false, depthWrite: false }));
  marker.visible = false;
  marker.renderOrder = 6;
  marker.layers.enable(HIGHLIGHT_LAYER);
  selectionMarkerLayer.add(marker);
  group.add(selectionMarkerLayer);
  const meshes: Mesh[] = [];
  const placements = new Set<string>();
  const starts: number[] = [], ends: number[] = [];
  const defaultCore = new ShaderMaterial({
    vertexShader: proxyVertex, fragmentShader: proxyFragment,
    uniforms: { core: { value: new Color(0x5ab6af) }, surfaceOpacity: { value: 1 } },
  });
  const glassCore = defaultCore.clone();
  glassCore.transparent = true;
  glassCore.depthWrite = false;
  glassCore.side = DoubleSide;
  glassCore.forceSinglePass = true;
  glassCore.uniforms.surfaceOpacity.value = 0.4;
  const selectedMaterial = new LineBasicMaterial({ color: 0xffe6a3, depthTest: false });
  for (const ref of atlas.references) {
    if (ref.availability !== 'available') continue;
    for (const proxy of ref.proxies) {
      if (placements.has(proxy.placementId)) continue;
      placements.add(proxy.placementId);
      const { silhouette } = proxy;
      let geometry: BufferGeometry;
      if (silhouette) {
        geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(silhouette.vertices.flat(), 3));
        geometry.setIndex(silhouette.triangles.flat());
        geometry.computeVertexNormals();
      } else {
        const shape = new Shape(proxy.footprint.map(([x, z]) => new Vector2(x, -z)));
        geometry = new ExtrudeGeometry(shape, { depth: proxy.maxY - proxy.minY, bevelEnabled: false });
        geometry.rotateX(-Math.PI / 2);
        geometry.translate(0, proxy.minY, 0);
      }
      const box = new Mesh(geometry, silhouette ? glassCore : defaultCore);
      box.userData.referenceId = ref.referenceId;
      box.userData.label = ref.label;
      const edges = new EdgesGeometry(geometry, 20);
      const positions = edges.getAttribute('position');
      for (let index = 0; index < positions.count; index += 2) {
        starts.push(positions.getX(index), positions.getY(index), positions.getZ(index));
        ends.push(positions.getX(index + 1), positions.getY(index + 1), positions.getZ(index + 1));
      }
      const selection = new LineSegments(edges, selectedMaterial);
      selection.visible = false;
      selection.renderOrder = 2;
      selection.layers.enable(HIGHLIGHT_LAYER);
      box.add(selection);
      meshes.push(box);
      group.add(box);
    }
  }
  if (starts.length) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
    geometry.setAttribute('edgeStart', new InstancedBufferAttribute(new Float32Array(starts), 3));
    geometry.setAttribute('edgeEnd', new InstancedBufferAttribute(new Float32Array(ends), 3));
    geometry.instanceCount = starts.length / 3;
    const outlines = new LineSegments(geometry, new ShaderMaterial({
      vertexShader: edgeVertex, fragmentShader: edgeFragment,
      uniforms: { color: { value: new Color(0xc3faf1) } },
    }));
    // The positions used for GPU culling would describe only the shared unit segment.
    outlines.frustumCulled = false;
    group.add(outlines);
  } else {
    defaultCore.dispose();
    selectedMaterial.dispose();
    glassCore.dispose();
  }
  return { group, meshes, selectionMarkerLayer, edgeCount: starts.length / 3, select(id?: string) {
    let selectedMesh: Mesh | undefined;
    for (const box of meshes) {
      const selection = box.children[0];
      selection.visible = id != null && id === box.userData.referenceId;
      if (selection.visible) selectedMesh ??= box;
    }
    marker.visible = selectedMesh != null;
    if (selectedMesh) {
      const { geometry } = selectedMesh;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const bounds = geometry.boundingBox!;
      bounds.getCenter(marker.position);
      marker.position.y = bounds.max.y;
    }
  } };
}

export function disposeTacticalScene(root: Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  root.traverse(object => {
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof Points) resources.add(object.geometry);
    if (object instanceof Sprite && object.material.map) resources.add(object.material.map);
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof Points || object instanceof Sprite) resources.add(object.material);
  });
  for (const resource of resources) resource.dispose();
  root.clear();
}

export function pinPosition(x: number, y: number, z: number, terrain: Terrain): Vector3 {
  return new Vector3(x, (tacticalTerrainHeight(terrain, x, z) ?? y) + 5, z);
}
