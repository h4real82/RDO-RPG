import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, EdgesGeometry, ExtrudeGeometry, Float32BufferAttribute, Group,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Shape, ShaderMaterial, Sprite, SpriteMaterial,
  SRGBColorSpace, Vector2, Vector3, type Object3D,
} from 'three';
import type { TacticalAtlas } from '@rdo-rpg/world-contracts';
import type { RoadTarget } from '../player/RoadRecovery';
import { tacticalTerrainHeight, type resolveTacticalAtlas } from './TacticalAtlas';
import { proxyFragment, proxyVertex, terrainFragment, terrainVertex } from './shaders/TacticalShaders';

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
  return new Mesh(geometry, new ShaderMaterial({ vertexShader: terrainVertex, fragmentShader: terrainFragment }));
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

export function makeProxies(atlas: ResolvedAtlas) {
  const group = new Group();
  const meshes: Mesh[] = [];
  const outlines = new Map<string, LineSegments>();
  const defaultCore = new ShaderMaterial({
    vertexShader: proxyVertex, fragmentShader: proxyFragment, uniforms: { core: { value: new Color(0x5ab6af) } },
  });
  const edgeMaterial = new LineBasicMaterial({ color: 0xc3faf1 });
  const selectedMaterial = new LineBasicMaterial({ color: 0xffe6a3, depthTest: false });
  for (const ref of atlas.references) {
    if (ref.availability !== 'available') continue;
    for (const proxy of ref.proxies) {
      if (outlines.has(proxy.placementId)) continue;
      const shape = new Shape(proxy.footprint.map(([x, z]) => new Vector2(x, -z)));
      const geometry = new ExtrudeGeometry(shape, { depth: proxy.maxY - proxy.minY, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, proxy.minY, 0);
      const box = new Mesh(geometry, defaultCore);
      box.userData.referenceId = ref.referenceId;
      box.userData.label = ref.label;
      const edges = new EdgesGeometry(geometry, 20);
      box.add(new LineSegments(edges, edgeMaterial));
      const selection = new LineSegments(edges, selectedMaterial);
      selection.visible = false;
      selection.renderOrder = 2;
      selection.layers.enable(HIGHLIGHT_LAYER);
      box.add(selection);
      outlines.set(proxy.placementId, selection);
      meshes.push(box);
      group.add(box);
    }
  }
  return { group, meshes, select(id?: string) {
    for (const box of meshes) {
      const selection = box.children[1];
      selection.visible = id != null && id === box.userData.referenceId;
    }
  } };
}

export function disposeTacticalScene(root: Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  root.traverse(object => {
    if (object instanceof Mesh || object instanceof LineSegments) resources.add(object.geometry);
    if (object instanceof Sprite && object.material.map) resources.add(object.material.map);
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof Sprite) resources.add(object.material);
  });
  for (const resource of resources) resource.dispose();
  root.clear();
}

export function pinPosition(x: number, y: number, z: number, terrain: Terrain): Vector3 {
  return new Vector3(x, (tacticalTerrainHeight(terrain, x, z) ?? y) + 5, z);
}
