import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Plane,
  Raycaster,
  SphereGeometry,
  Vector3
} from 'three';
import {
  splitWallSegment,
  type WallSegmentData
} from './EditorPolygonHelper';

export interface WallVertexNode {
  id: string;
  x: number;
  z: number;
  connectedSegments: Array<{ segmentId: string; end: 'start' | 'end' }>;
  mesh: Mesh;
}

export interface WallGizmoDragState {
  vertexId: string;
  startRayPoint: Vector3;
  initialX: number;
  initialZ: number;
}

export class EditorWallGizmo extends Group {
  private segments: WallSegmentData[] = [];
  private vertices: Map<string, WallVertexNode> = new Map();
  private segmentMeshes: Map<string, Mesh> = new Map();

  private wallGroup: Group;
  private nodesGroup: Group;

  private nodeMaterial: MeshBasicMaterial;
  private selectedNodeMaterial: MeshBasicMaterial;
  private wallMaterial: MeshStandardMaterial;
  private activeWallMaterial: MeshStandardMaterial;

  private floorY = 0;
  private dragPlane = new Plane(new Vector3(0, 1, 0), 0);
  private planeIntersect = new Vector3();

  private activeDrag: WallGizmoDragState | null = null;
  private selectedSegmentId: string | null = null;
  private selectedVertexId: string | null = null;

  constructor() {
    super();
    this.name = 'editor-wall-gizmo';
    this.renderOrder = 950;
    this.visible = false;

    this.wallGroup = new Group();
    this.wallGroup.name = 'wall-gizmo-segments';
    this.add(this.wallGroup);

    this.nodesGroup = new Group();
    this.nodesGroup.name = 'wall-gizmo-nodes';
    this.add(this.nodesGroup);

    this.nodeMaterial = new MeshBasicMaterial({
      color: new Color('#38bdf8'),
      depthTest: false,
      transparent: true,
      opacity: 0.95
    });

    this.selectedNodeMaterial = new MeshBasicMaterial({
      color: new Color('#facc15'),
      depthTest: false,
      transparent: true,
      opacity: 1.0
    });

    this.wallMaterial = new MeshStandardMaterial({
      color: new Color('#785a44'),
      roughness: 0.8,
      transparent: true,
      opacity: 0.75,
      depthTest: false
    });

    this.activeWallMaterial = new MeshStandardMaterial({
      color: new Color('#d4af37'),
      roughness: 0.6,
      transparent: true,
      opacity: 0.9,
      depthTest: false
    });
  }

  setFloorY(floorY: number): void {
    this.floorY = floorY;
    this.dragPlane.set(new Vector3(0, 1, 0), -floorY);
    this.rebuildMeshes();
  }

  setSegments(segments: WallSegmentData[], floorY = this.floorY): void {
    this.segments = segments.map(s => ({
      ...s,
      start: [...s.start] as [number, number],
      end: [...s.end] as [number, number]
    }));
    this.floorY = floorY;
    this.dragPlane.set(new Vector3(0, 1, 0), -floorY);
    this.rebuildMeshes();
  }

  getSegments(): WallSegmentData[] {
    return this.segments.map(s => ({
      ...s,
      start: [...s.start] as [number, number],
      end: [...s.end] as [number, number]
    }));
  }

  getSelectedSegment(): WallSegmentData | null {
    if (!this.selectedSegmentId) return null;
    return this.segments.find(s => s.id === this.selectedSegmentId) ?? null;
  }

  getSelectedVertex(): WallVertexNode | null {
    if (!this.selectedVertexId) return null;
    return this.vertices.get(this.selectedVertexId) ?? null;
  }

  selectSegment(segmentId: string | null): void {
    this.selectedSegmentId = segmentId;
    for (const [id, mesh] of this.segmentMeshes) {
      mesh.material = id === segmentId ? this.activeWallMaterial : this.wallMaterial;
    }
  }

  selectVertex(vertexId: string | null): void {
    this.selectedVertexId = vertexId;
    for (const [id, node] of this.vertices) {
      node.mesh.material = id === vertexId ? this.selectedNodeMaterial : this.nodeMaterial;
    }
  }

  private rebuildMeshes(): void {
    // Vorherige Geometrien bereinigen
    while (this.wallGroup.children.length) {
      const child = this.wallGroup.children.pop() as Mesh;
      child.geometry.dispose();
    }
    while (this.nodesGroup.children.length) {
      const child = this.nodesGroup.children.pop() as Mesh;
      child.geometry.dispose();
    }
    this.segmentMeshes.clear();
    this.vertices.clear();

    if (!this.segments.length) return;

    // 1. Erzeuge Wandsegment-Meshes
    for (const seg of this.segments) {
      const [sx, sz] = seg.start;
      const [ex, ez] = seg.end;
      const dx = ex - sx;
      const dz = ez - sz;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;

      const height = seg.height ?? 2.65;
      const thickness = seg.thickness ?? 0.15;

      const geom = new BoxGeometry(thickness, height, length);
      const mesh = new Mesh(geom, seg.id === this.selectedSegmentId ? this.activeWallMaterial : this.wallMaterial);
      mesh.name = `wall-mesh-${seg.id}`;
      mesh.userData.segmentId = seg.id;
      mesh.userData.isWallSegment = true;

      // Positionieren und Drehen
      mesh.position.set((sx + ex) / 2, this.floorY + height / 2, (sz + ez) / 2);
      mesh.rotation.y = Math.atan2(dx, dz);

      this.wallGroup.add(mesh);
      this.segmentMeshes.set(seg.id, mesh);
    }

    // 2. Erzeuge Verbundene Knotenpunkte (Vertices)
    const vertexMap = new Map<string, { x: number; z: number; connected: Array<{ segmentId: string; end: 'start' | 'end' }> }>();

    const vertexKey = (x: number, z: number) => `${Math.round(x * 100) / 100}:${Math.round(z * 100) / 100}`;

    for (const seg of this.segments) {
      const k1 = vertexKey(seg.start[0], seg.start[1]);
      if (!vertexMap.has(k1)) {
        vertexMap.set(k1, { x: seg.start[0], z: seg.start[1], connected: [] });
      }
      vertexMap.get(k1)!.connected.push({ segmentId: seg.id, end: 'start' });

      const k2 = vertexKey(seg.end[0], seg.end[1]);
      if (!vertexMap.has(k2)) {
        vertexMap.set(k2, { x: seg.end[0], z: seg.end[1], connected: [] });
      }
      vertexMap.get(k2)!.connected.push({ segmentId: seg.id, end: 'end' });
    }

    const sphereGeom = new SphereGeometry(0.16, 16, 16);

    for (const [key, data] of vertexMap) {
      const nodeMesh = new Mesh(sphereGeom.clone(), key === this.selectedVertexId ? this.selectedNodeMaterial : this.nodeMaterial);
      nodeMesh.name = `wall-vertex-${key}`;
      nodeMesh.userData.vertexId = key;
      nodeMesh.userData.isWallVertex = true;
      nodeMesh.position.set(data.x, this.floorY + 0.1, data.z);

      this.nodesGroup.add(nodeMesh);
      this.vertices.set(key, {
        id: key,
        x: data.x,
        z: data.z,
        connectedSegments: data.connected,
        mesh: nodeMesh
      });
    }
  }

  intersectRay(raycaster: Raycaster): { type: 'vertex' | 'segment'; id: string; point: Vector3 } | null {
    if (!this.visible) return null;

    // 1. Zuerst Knotenpunkte prüfen (höhere Priorität)
    const nodeHits = raycaster.intersectObjects(this.nodesGroup.children, false);
    if (nodeHits.length > 0) {
      const hit = nodeHits[0];
      const vertexId = hit.object.userData.vertexId as string;
      if (vertexId) return { type: 'vertex', id: vertexId, point: hit.point };
    }

    // 2. Dann Wandsegmente prüfen
    const wallHits = raycaster.intersectObjects(this.wallGroup.children, false);
    if (wallHits.length > 0) {
      const hit = wallHits[0];
      const segmentId = hit.object.userData.segmentId as string;
      if (segmentId) return { type: 'segment', id: segmentId, point: hit.point };
    }

    return null;
  }

  startDragVertex(vertexId: string, raycaster: Raycaster): WallGizmoDragState | null {
    const vertex = this.vertices.get(vertexId);
    if (!vertex) return null;

    this.selectVertex(vertexId);
    const hit = raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect);
    const startPoint = hit ? hit.clone() : new Vector3(vertex.x, this.floorY, vertex.z);

    this.activeDrag = {
      vertexId,
      startRayPoint: startPoint,
      initialX: vertex.x,
      initialZ: vertex.z
    };

    return this.activeDrag;
  }

  updateDragVertex(drag: WallGizmoDragState, raycaster: Raycaster, snap = true): { x: number; z: number } | null {
    const hit = raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect);
    if (!hit) return null;

    let nextX = hit.x;
    let nextZ = hit.z;

    if (snap) {
      // 10cm Snapping
      nextX = Math.round(nextX * 10) / 10;
      nextZ = Math.round(nextZ * 10) / 10;
    }

    // Aktualisiere alle verbundenen Segmente gemeinsam (Wasserdichte Topologie)
    const vertex = this.vertices.get(drag.vertexId);
    if (!vertex) return null;

    for (const conn of vertex.connectedSegments) {
      const seg = this.segments.find(s => s.id === conn.segmentId);
      if (!seg) continue;
      if (conn.end === 'start') {
        seg.start = [nextX, nextZ];
      } else {
        seg.end = [nextX, nextZ];
      }
    }

    vertex.x = nextX;
    vertex.z = nextZ;
    vertex.mesh.position.set(nextX, this.floorY + 0.1, nextZ);

    this.rebuildMeshes();
    return { x: nextX, z: nextZ };
  }

  endDrag(): void {
    this.activeDrag = null;
  }

  splitSegment(segmentId: string, splitPoint: [number, number]): boolean {
    const segIdx = this.segments.findIndex(s => s.id === segmentId);
    if (segIdx < 0) return false;

    const seg = this.segments[segIdx];
    const [part1, part2] = splitWallSegment(seg, splitPoint);

    this.segments.splice(segIdx, 1, part1, part2);
    this.selectedSegmentId = part1.id;
    this.rebuildMeshes();
    return true;
  }

  removeVertex(vertexId: string): boolean {
    const vertex = this.vertices.get(vertexId);
    if (!vertex || vertex.connectedSegments.length === 0) return false;

    // Wenn genau 2 Segmente verbunden sind: Verschmelze zu einem durchgehenden Segment
    if (vertex.connectedSegments.length === 2) {
      const connA = vertex.connectedSegments[0];
      const connB = vertex.connectedSegments[1];
      const segA = this.segments.find(s => s.id === connA.segmentId);
      const segB = this.segments.find(s => s.id === connB.segmentId);

      if (segA && segB) {
        // Starte von dem Endpunkt von A, der NICHT der gelöschte Vertex ist
        const startPoint: [number, number] = connA.end === 'start' ? segA.end : segA.start;
        // Ende an dem Endpunkt von B, der NICHT der gelöschte Vertex ist
        const endPoint: [number, number] = connB.end === 'start' ? segB.end : segB.start;

        const merged: WallSegmentData = {
          id: `wall-merged-${Date.now()}`,
          start: startPoint,
          end: endPoint,
          thickness: segA.thickness ?? 0.15,
          height: segA.height ?? 2.65,
          openings: [...(segA.openings ?? []), ...(segB.openings ?? [])],
          wallFade: segA.wallFade ?? true
        };

        this.segments = this.segments.filter(s => s.id !== segA.id && s.id !== segB.id);
        this.segments.push(merged);
        this.selectedVertexId = null;
        this.rebuildMeshes();
        return true;
      }
    }

    // Wenn nur 1 Segment verbunden ist (freies Ende): Entferne das Segment
    if (vertex.connectedSegments.length === 1) {
      const conn = vertex.connectedSegments[0];
      this.segments = this.segments.filter(s => s.id !== conn.segmentId);
      this.selectedVertexId = null;
      this.rebuildMeshes();
      return true;
    }

    return false;
  }

  dispose(): void {
    while (this.wallGroup.children.length) {
      const child = this.wallGroup.children.pop() as Mesh;
      child.geometry.dispose();
    }
    while (this.nodesGroup.children.length) {
      const child = this.nodesGroup.children.pop() as Mesh;
      child.geometry.dispose();
    }

    this.nodeMaterial.dispose();
    this.selectedNodeMaterial.dispose();
    this.wallMaterial.dispose();
    this.activeWallMaterial.dispose();
  }
}
