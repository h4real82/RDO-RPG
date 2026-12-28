import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Points,
  ShaderMaterial,
  Shape,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WireframeGeometry,
  type Object3D,
} from 'three';
import type { TacticalAtlas } from '@rdo-rpg/world-contracts';
import type { RoadTarget } from '../player/RoadRecovery';
import { fillVisualTerrainGaps, smoothBoundaryPolygon, tacticalTerrainHeight, type resolveTacticalAtlas } from './TacticalAtlas';
import type { DynamicEditorObject, DynamicRoomOverlay } from './TacticalDynamicWorldSync';
import {
  edgeFragment,
  edgeVertex,
  particleFragment,
  particleVertex,
  proxyFragment,
  proxyVertex,
  terrainFragment,
  terrainVertex,
} from './shaders/TacticalShaders';

export type ResolvedAtlas = ReturnType<typeof resolveTacticalAtlas>;
type Terrain = TacticalAtlas['terrain'];
type XZ = readonly [number, number];
export const HIGHLIGHT_LAYER = 1;

export function makeTerrain(terrain: Terrain): Mesh {
  const filled = fillVisualTerrainGaps(terrain);
  const { columns, rows, origin, step, heights, cellMask } = filled;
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

/** Rasterizes the smooth closed boundary polygon into an anti-aliased mask texture for exact GPU clipping. */
function makeBoundaryMaskTexture(
  terrain: Terrain,
  boundaryPolygon: readonly XZ[],
): CanvasTexture | undefined {
  if (typeof document === 'undefined' || boundaryPolygon.length < 3) return undefined;
  const smooth = smoothBoundaryPolygon(boundaryPolygon, 3);
  const { origin, step, columns, rows } = terrain;
  const worldW = Math.max(1, (columns - 1) * step);
  const worldH = Math.max(1, (rows - 1) * step);
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  ctx.beginPath();
  for (let i = 0; i < smooth.length; i++) {
    const px = ((smooth[i][0] - origin[0]) / worldW) * size;
    const py = ((smooth[i][1] - origin[1]) / worldH) * size;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function makeTerrainGrid(
  terrain: Terrain,
  radarRadius = { value: -1 },
  boundaryPolygon?: readonly XZ[],
) {
  const visual = fillVisualTerrainGaps(terrain);
  const { columns, rows, origin, step, heights, cellMask } = visual;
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
  const worldW = (columns - 1) * step;
  const worldH = (rows - 1) * step;
  const halfWidth = worldW / 2;
  const halfDepth = worldH / 2;
  const maskTexture = boundaryPolygon ? makeBoundaryMaskTexture(terrain, boundaryPolygon) : undefined;
  const grid = new Mesh(geometry, new ShaderMaterial({
    vertexShader: terrainVertex,
    fragmentShader: terrainFragment,
    transparent: true,
    uniforms: {
      radarRadius,
      radarCentre: { value: new Vector2(origin[0] + halfWidth, origin[1] + halfDepth) },
      radarExtent: { value: Math.hypot(halfWidth, halfDepth) + 22 },
      boundaryMask: { value: maskTexture ?? null },
      terrainOrigin: { value: new Vector2(origin[0], origin[1]) },
      terrainSize: { value: new Vector2(Math.max(1, worldW), Math.max(1, worldH)) },
      useBoundaryMask: { value: maskTexture ? 1 : 0 },
    },
  }));
  grid.frustumCulled = false;
  return grid;
}

/** Smooth glowing perimeter vector line following VALENTINE_BOUNDARY.polygon (eliminates stair-step visual edges). */
export function makeBoundaryOutline(
  terrain: Terrain,
  polygon: readonly XZ[],
  datumY: number,
): Group {
  const group = new Group();
  group.name = 'Valentine smooth boundary';
  const smooth = smoothBoundaryPolygon(polygon, 3);
  if (smooth.length < 3) return group;

  const visual = fillVisualTerrainGaps(terrain);
  const vertices: number[] = [];
  const posts: number[] = [];
  for (let i = 0; i < smooth.length; i++) {
    const [x, z] = smooth[i];
    const y = (tacticalTerrainHeight(visual, x, z) ?? datumY) + 0.85;
    vertices.push(x, y, z);
    if (i % 12 === 0) {
      posts.push(x, y - 0.5, z, x, y + 7.5, z);
    }
  }
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  const line = new LineLoop(lineGeo, new LineBasicMaterial({ color: 0x4ef5ff, transparent: true, opacity: 0.92 }));
  line.layers.enable(HIGHLIGHT_LAYER);
  line.renderOrder = 3;
  group.add(line);

  if (posts.length) {
    const postGeo = new BufferGeometry();
    postGeo.setAttribute('position', new Float32BufferAttribute(posts, 3));
    const postLines = new LineSegments(postGeo, new LineBasicMaterial({ color: 0x4ef5ff, transparent: true, opacity: 0.42 }));
    postLines.renderOrder = 2;
    group.add(postLines);
  }
  return group;
}

export function makeDataParticles(terrain: Terrain, particleClock: { value: number }): Points<BufferGeometry, ShaderMaterial> {
  const { columns, rows, origin, step } = terrain;
  const spacing = Math.max(19, step);
  const positions: number[] = [];
  const phases: number[] = [];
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
    if (left && right && nextLeft && nextRight && at((i - 0.5) / count, 0)) {
      vertices.push(...left, ...nextLeft, ...right, ...right, ...nextLeft, ...nextRight);
    }
    left = nextLeft;
    right = nextRight;
  }
}

function strips(vertices: number[], color: number, opacity = 1): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  return new Mesh(geometry, new MeshBasicMaterial({
    color,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  }));
}

export function makeRoads(terrain: Terrain, targets: readonly RoadTarget[]): Mesh {
  const visual = fillVisualTerrainGaps(terrain);
  const vertices: number[] = [];
  let previous: RoadTarget | undefined;
  for (const point of targets) {
    if (previous?.source.traceId === point.source.traceId && previous.source.pointIndex + 1 === point.source.pointIndex) {
      drape(vertices, visual, [previous.position.x, previous.position.z], [point.position.x, point.position.z], 0.25, 3.0);
    }
    previous = point;
  }
  return strips(vertices, 0x8ad6de, 0.72);
}

export function makeLabel(text: string, color: string, width: number, height: number): Sprite {
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = Math.round(canvas.height * width / height);
  const { width: textureWidth, height: textureHeight } = canvas;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(7, 22, 32, 0.86)';
  ctx.fillRect(2, 5, textureWidth - 4, textureHeight - 10);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 7, textureWidth - 8, textureHeight - 14);
  ctx.fillStyle = color;
  ctx.font = 'bold 56px system-ui';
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
  const visual = fillVisualTerrainGaps(terrain);
  const group = new Group();
  for (const { id, polygon } of sectors) {
    const vertices: number[] = [];
    let x = 0, z = 0;
    for (let index = 0; index < polygon.length; index++) {
      const current = polygon[index], next = polygon[(index + 1) % polygon.length];
      drape(vertices, visual, current, next, 0.48, 0.9);
      x += current[0] / polygon.length;
      z += current[1] / polygon.length;
    }
    const edge = strips(vertices, 0x3ecae0, 0.72);
    edge.layers.enable(HIGHLIGHT_LAYER);
    group.add(edge);
    const y = tacticalTerrainHeight(visual, x, z);
    if (y != null) {
      const label = makeLabel(id, '#9ff7ff', 17, 15);
      label.position.set(x, y + 4.5, z);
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
  const lines = new LineSegments(geometry, new LineBasicMaterial({ color: 0x62e6b0, transparent: true, opacity: 0.7 }));
  lines.name = 'Valentine shade trees';
  lines.visible = false;
  return lines;
}

/** Builds clean wireframe proxies for all buildings with subtle Fresnel glass core (no heavy opaque boxes). */
export function makeProxies(atlas: ResolvedAtlas) {
  const group = new Group();
  const selectionMarkerLayer = new Group();
  selectionMarkerLayer.visible = false;
  const marker = new Mesh(new ConeGeometry(3.6, 8.5, 4).rotateZ(Math.PI).translate(0, 7.5, 0),
    new MeshBasicMaterial({ color: 0xffbd55, depthTest: false, depthWrite: false }));
  marker.visible = false;
  marker.renderOrder = 6;
  marker.layers.enable(HIGHLIGHT_LAYER);
  selectionMarkerLayer.add(marker);
  group.add(selectionMarkerLayer);

  const meshes: Mesh[] = [];
  const placements = new Set<string>();
  const starts: number[] = [], ends: number[] = [];
  const wireGlass = new ShaderMaterial({
    vertexShader: proxyVertex,
    fragmentShader: proxyFragment,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { core: { value: new Color(0x1e8f9e) }, surfaceOpacity: { value: 0.24 } },
  });
  const selectedMaterial = new LineBasicMaterial({ color: 0xffcf70, depthTest: false });
  const transformedMaterial = new LineBasicMaterial({ color: 0x8effd2, depthTest: false });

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
      const box = new Mesh(geometry, wireGlass);
      box.userData.referenceId = ref.referenceId;
      box.userData.label = ref.label;
      box.userData.syncState = ref.syncState ?? 'baked';

      const edges = new EdgesGeometry(geometry, silhouette ? 18 : 22);
      const positions = edges.getAttribute('position');
      for (let index = 0; index < positions.count; index += 2) {
        starts.push(positions.getX(index), positions.getY(index), positions.getZ(index));
        ends.push(positions.getX(index + 1), positions.getY(index + 1), positions.getZ(index + 1));
      }
      const selection = new LineSegments(edges, selectedMaterial);
      selection.visible = false;
      selection.renderOrder = 3;
      selection.layers.enable(HIGHLIGHT_LAYER);
      box.add(selection);

      if (ref.syncState === 'transformed') {
        const syncOutline = new LineSegments(edges, transformedMaterial);
        syncOutline.renderOrder = 2;
        box.add(syncOutline);
      }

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
      vertexShader: edgeVertex,
      fragmentShader: edgeFragment,
      uniforms: { color: { value: new Color(0x88f5ff) } },
    }));
    outlines.frustumCulled = false;
    outlines.layers.enable(HIGHLIGHT_LAYER);
    group.add(outlines);
  } else {
    wireGlass.dispose();
    selectedMaterial.dispose();
    transformedMaterial.dispose();
  }
  return {
    group,
    meshes,
    selectionMarkerLayer,
    edgeCount: starts.length / 3,
    select(id?: string) {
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
    },
  };
}

/** Builds wireframe proxies for dynamically added/updated World-Editor objects. */
export function makeEditorObjectsLayer(
  terrain: Terrain,
  objects: readonly DynamicEditorObject[],
): { group: Group; meshes: Mesh[] } {
  const group = new Group();
  group.name = 'World-Editor dynamic objects';
  const meshes: Mesh[] = [];
  if (!objects.length) return { group, meshes };

  const visual = fillVisualTerrainGaps(terrain);
  const fillMaterial = new MeshBasicMaterial({
    color: 0x7ef7c9,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const edgeMaterial = new LineBasicMaterial({ color: 0x7ef7c9, transparent: true, opacity: 0.9 });

  for (const obj of objects) {
    const geo = new BoxGeometry(obj.size.x, obj.size.y, obj.size.z);
    const mesh = new Mesh(geo, fillMaterial);
    const groundY = tacticalTerrainHeight(visual, obj.position.x, obj.position.z) ?? obj.position.y;
    const baseY = obj.position.y > 0 ? obj.position.y : groundY;
    mesh.position.set(obj.position.x, baseY + obj.size.y / 2, obj.position.z);
    mesh.rotation.y = obj.yaw;
    mesh.userData.editorObjectId = obj.id;
    mesh.userData.label = obj.label;

    const edges = new LineSegments(new EdgesGeometry(geo), edgeMaterial);
    edges.layers.enable(HIGHLIGHT_LAYER);
    mesh.add(edges);
    meshes.push(mesh);
    group.add(mesh);
  }
  return { group, meshes };
}

/** Builds wireframe interior room overlays published by the World-Editor. */
export function makeRoomsLayer(
  terrain: Terrain,
  rooms: readonly DynamicRoomOverlay[],
  datumY: number,
): Group {
  const group = new Group();
  group.name = 'World-Editor dynamic rooms';
  if (!rooms.length) return group;

  const visual = fillVisualTerrainGaps(terrain);
  const material = new LineBasicMaterial({ color: 0xffd78c, transparent: true, opacity: 0.78 });
  for (const room of rooms) {
    if (room.polygon.length < 3) continue;
    const vertices: number[] = [];
    for (const [px, pz] of room.polygon) {
      const y = (tacticalTerrainHeight(visual, px, pz) ?? datumY) + 1.1;
      vertices.push(px, y, pz);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    const loop = new LineLoop(geo, material);
    loop.userData.roomId = `${room.targetId}:${room.id}`;
    group.add(loop);
  }
  return group;
}

export function disposeTacticalScene(root: Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  root.traverse(object => {
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof LineLoop || object instanceof Points) {
      resources.add(object.geometry);
    }
    if (object instanceof Sprite && object.material.map) resources.add(object.material.map);
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof LineLoop
      || object instanceof Points || object instanceof Sprite) {
      resources.add(object.material);
    }
  });
  for (const resource of resources) resource.dispose();
  root.clear();
}

export function pinPosition(x: number, y: number, z: number, terrain: Terrain): Vector3 {
  return new Vector3(x, (tacticalTerrainHeight(terrain, x, z) ?? y) + 5, z);
}
