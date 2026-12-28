import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  Raycaster,
  RingGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { TacticalPlayerPin } from '@rdo-rpg/shared';
import type { RoadTarget } from '../player/RoadRecovery';
import {
  disposeTacticalScene,
  HIGHLIGHT_LAYER,
  makeBoundaryOutline,
  makeDataParticles,
  makeEditorObjectsLayer,
  makeLabel,
  makeProxies,
  makeRoads,
  makeRoomsLayer,
  makeSectors,
  makeShadeTrees,
  makeTerrain,
  makeTerrainGrid,
  pinPosition,
  type ResolvedAtlas,
} from './TacticalMapGeometry';
import { blurFragment, compositeFragment, compositeVertex } from './shaders/TacticalShaders';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import type { TacticalActivityMarker } from './TacticalActivityLayer';
import { TacticalPinBatch, type TacticalBatchPin } from './TacticalPinBatch';
import { TacticalRouteLayer } from './TacticalRouteLayer';
import { TacticalLayerControls, type TacticalFilterPreset, type TacticalLayer } from './TacticalLayerControls';
import { compareSelection, sectorContains, type TacticalIdentity } from './TacticalSelection';
import type { RouteView } from './RouteState';
import type { TacticalHeatmapGrid, TacticalPulse } from './TacticalActivityAccumulator';
import { TacticalHeatmapLayer } from './TacticalHeatmapLayer';
import type { DynamicEditorObject, DynamicRoomOverlay } from './TacticalDynamicWorldSync';

const BACKGROUND = new Color(0x06131d);
const BLACK = new Color(0);
const COMPACT_INTERVAL_MS = 100;
const RADAR_PERIOD_MS = 6400;
const PARTICLE_PERIOD_MS = 5000;
const MARKER_PULSE_PERIOD_MS = 2400;
const DEFAULT_CAMERA_DISTANCE = 720;
export const DEFAULT_AZIMUTH_RAD = (-22 * Math.PI) / 180;
export const DEFAULT_ELEVATION_RAD = (38 * Math.PI) / 180;
const MIN_ELEVATION_RAD = (26 * Math.PI) / 180;
const MAX_ELEVATION_RAD = (80 * Math.PI) / 180;

export interface MapFocus {
  x: number;
  z: number;
  size: number;
  azimuth?: number;
  elevation?: number;
  compactAlpha?: number;
  minimal?: boolean;
}

interface Viewport { x: number; y: number; width: number; height: number }
type AtlasWithTerrain = ResolvedAtlas & { terrain: NonNullable<ResolvedAtlas['terrain']> };
type GroundRing = Mesh<RingGeometry, MeshBasicMaterial>;
interface PlayerVisual {
  group: Group;
  shape: Mesh<ShapeGeometry, MeshBasicMaterial>;
  ring: GroundRing;
}

function playerShape(local: boolean): ShapeGeometry {
  return new ShapeGeometry(new Shape(local
    ? [new Vector2(0, 5), new Vector2(-4, -3), new Vector2(0, -1), new Vector2(4, -3)]
    : [new Vector2(0, 4), new Vector2(-3, 0), new Vector2(0, -4), new Vector2(3, 0)])).rotateX(-Math.PI / 2);
}

function makeGroundRing(color?: Color | string | number): GroundRing {
  const ring = new Mesh(new RingGeometry(5, 6.4, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: color ?? 0xffffff, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }));
  ring.renderOrder = 5;
  ring.visible = false;
  return ring;
}

function updateGroundRing(ring: GroundRing, visible: boolean, scale: number, opacity: number): void {
  ring.visible = visible;
  ring.scale.setScalar(scale);
  ring.material.opacity = opacity;
}

export class TacticalMapRenderer {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2200);
  private readonly blurScene = new Scene();
  private readonly blurCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 2);
  private readonly compositeScene = new Scene();
  private readonly compositeCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 2);
  private readonly compactMap = new WebGLRenderTarget(1, 1);
  private readonly briefingMap = new WebGLRenderTarget(1, 1);
  private readonly highlights = new WebGLRenderTarget(1, 1);
  private readonly blurTemp = new WebGLRenderTarget(1, 1);
  private readonly blurUniforms = {
    source: { value: this.highlights.texture },
    direction: { value: new Vector2() },
  };
  private readonly radarRadius = { value: -1 };
  private readonly particleClock = { value: 0 };
  private readonly uniforms = {
    mapColor: { value: this.compactMap.texture },
    highlights: { value: this.highlights.texture },
    glow: { value: 0 },
    scanOffset: { value: 0 },
    scanWeight: { value: 0 },
    outputAlpha: { value: 1 },
  };
  private readonly sectors: Group;
  private readonly boundaryOutline: Group;
  private readonly terrain: Mesh;
  private readonly grid: ReturnType<typeof makeTerrainGrid>;
  private readonly route = new TacticalRouteLayer();
  private readonly buildings: ReturnType<typeof makeProxies>;
  private readonly shadeTrees: ReturnType<typeof makeShadeTrees>;
  private readonly particles: ReturnType<typeof makeDataParticles>;
  private readonly heatmap: TacticalHeatmapLayer;
  private readonly editorObjectsGroup = new Group();
  private editorObjectMeshes: Mesh[] = [];
  private readonly roomsGroup = new Group();
  private readonly pulsesGroup = new Group();
  private readonly pulseMeshes = new Map<string, GroundRing>();
  private readonly markers = new Map<string, PlayerVisual>();
  private readonly players = new Group();
  private readonly npcs = new Group();
  private readonly activities = new Group();
  private readonly events = new Group();
  readonly layers = new TacticalLayerControls();
  readonly proxyIds: ReadonlySet<string>;
  private readonly npcMarkers = new Map<string, {
    group: Group; patrol: ReturnType<typeof makeLabel>; idle: ReturnType<typeof makeLabel>;
    pin: Mesh; ring: GroundRing; segment: LineSegments;
  }>();
  private renderedNpcs: readonly TacticalNpcMarker[] = [];
  private readonly activityPins = new TacticalPinBatch(this.activities, new CircleGeometry(2.5, 4).rotateX(-Math.PI / 2), 6);
  private readonly activityBeams = new Group();
  private readonly beamPins = new TacticalPinBatch(this.activityBeams,
    new CylinderGeometry(1.1, 2.4, 72, 8).translate(0, 36, 0), 5);
  private readonly eventPins = new TacticalPinBatch(this.events, new RingGeometry(4.5, 6, 4).rotateX(-Math.PI / 2), 7);
  private readonly datum: number;
  private readonly viewport = new Vector4();
  private readonly scissor = new Vector4();
  private readonly clearColor = new Color();
  private readonly size = new Vector2();
  private readonly ray = new Raycaster();
  private readonly cameraTarget = new Vector3();
  private readonly labelPoint = new Vector3();
  private compactUpdated = -Infinity;
  private generation = -1;
  private highlighted?: string;
  private lost = false;
  private currentAzimuth = DEFAULT_AZIMUTH_RAD;
  private currentElevation = DEFAULT_ELEVATION_RAD;
  private mapDraws = 0;
  private bloomDraws = 0;
  private compositeDraws = 0;

  constructor(private readonly renderer: WebGLRenderer, private readonly atlas: AtlasWithTerrain, roadTargets: readonly RoadTarget[]) {
    const heights = atlas.terrain.heights.filter((height): height is number => height != null);
    this.datum = (Math.min(...heights) + Math.max(...heights)) / 2;
    this.scene.background = BACKGROUND;
    this.sectors = makeSectors(atlas.terrain, atlas.sectors);
    this.boundaryOutline = makeBoundaryOutline(atlas.terrain, atlas.boundaryPolygon, this.datum);
    this.buildings = makeProxies(atlas);
    this.particles = makeDataParticles(atlas.terrain, this.particleClock);
    this.terrain = makeTerrain(atlas.terrain);
    this.grid = makeTerrainGrid(atlas.terrain, this.radarRadius, atlas.boundaryPolygon);

    const { origin: [minX, minZ], step, columns, rows } = atlas.terrain;
    const maxX = minX + (columns - 1) * step;
    const maxZ = minZ + (rows - 1) * step;
    this.heatmap = new TacticalHeatmapLayer({
      minX,
      minZ,
      maxX,
      maxZ,
      elevationY: this.datum,
      columns: Math.max(1, Math.ceil((maxX - minX) / 12)),
      rows: Math.max(1, Math.ceil((maxZ - minZ) / 12)),
    });

    this.scene.add(
      this.terrain,
      this.grid,
      this.heatmap.mesh,
      makeRoads(atlas.terrain, roadTargets),
      this.boundaryOutline,
      this.sectors,
      this.roomsGroup,
      this.buildings.group,
      this.editorObjectsGroup,
      this.route.group,
      this.pulsesGroup,
      this.players,
      this.npcs,
      this.activities,
      this.events,
      this.particles,
    );
    this.activities.add(this.activityBeams);
    this.shadeTrees = makeShadeTrees(atlas.shadeTrees);
    if (this.shadeTrees) this.scene.add(this.shadeTrees);

    this.proxyIds = new Set(this.buildings.meshes.map(mesh => mesh.userData.referenceId));
    if (atlas.dynamicWorld) {
      this.updateDynamicOverlays(atlas.dynamicWorld.editorObjects, atlas.dynamicWorld.rooms);
    }

    const blurQuad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      vertexShader: compositeVertex,
      fragmentShader: blurFragment,
      uniforms: this.blurUniforms,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    }));
    blurQuad.frustumCulled = false;
    this.blurScene.add(blurQuad);

    const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      vertexShader: compositeVertex,
      fragmentShader: compositeFragment,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    }));
    quad.frustumCulled = false;
    this.compositeScene.add(quad);
  }

  updateDynamicOverlays(editorObjects: readonly DynamicEditorObject[], rooms: readonly DynamicRoomOverlay[]): void {
    disposeTacticalScene(this.editorObjectsGroup);
    const builtObjects = makeEditorObjectsLayer(this.atlas.terrain, editorObjects);
    this.editorObjectMeshes = builtObjects.meshes;
    while (builtObjects.group.children.length) {
      this.editorObjectsGroup.add(builtObjects.group.children[0]);
    }
    this.editorObjectsGroup.visible = this.layers.isVisible('editorObjects');

    disposeTacticalScene(this.roomsGroup);
    const builtRooms = makeRoomsLayer(this.atlas.terrain, rooms, this.datum);
    while (builtRooms.children.length) {
      this.roomsGroup.add(builtRooms.children[0]);
    }
    this.roomsGroup.visible = this.layers.isVisible('rooms');
    this.compactUpdated = -Infinity;
  }

  updateHeatmap(grid: TacticalHeatmapGrid): void {
    this.heatmap.update(grid, this.layers.isVisible('heatmap'));
  }

  updatePulses(pulses: readonly { id: string; x: number; y: number; z: number; progress: number; kind: 'event' | 'activity' }[]): void {
    const alive = new Set<string>();
    for (const pulse of pulses) {
      alive.add(pulse.id);
      let ring = this.pulseMeshes.get(pulse.id);
      if (!ring) {
        ring = makeGroundRing(pulse.kind === 'event' ? 0xff9a62 : 0x52ffe6);
        this.pulsesGroup.add(ring);
        this.pulseMeshes.set(pulse.id, ring);
      }
      const progress = Math.max(0, Math.min(1, (pulse as { progress?: number }).progress ?? 0));
      ring.position.copy(pinPosition(pulse.x, pulse.y, pulse.z, this.atlas.terrain));
      ring.position.y -= 3.6;
      updateGroundRing(ring, true, 0.9 + progress * 3.8, (1 - progress) * 0.85);
    }
    for (const [id, ring] of this.pulseMeshes) {
      if (!alive.has(id)) {
        ring.removeFromParent();
        ring.geometry.dispose();
        ring.material.dispose();
        this.pulseMeshes.delete(id);
      }
    }
  }

  updatePlayers(players: readonly TacticalPlayerPin[], generation: number): void {
    if (generation !== this.generation) {
      this.removeMarkers();
      this.generation = generation;
    }
    const ids = new Set(players.map(pin => pin.id));
    for (const [id, marker] of this.markers) {
      if (!ids.has(id)) this.removeMarker(id, marker);
    }
    for (const pin of players) {
      let marker = this.markers.get(pin.id);
      if (!marker) {
        const group = new Group();
        const shape = new Mesh(playerShape(pin.local), new MeshBasicMaterial({ color: pin.local ? 0xffe6a3 : 0xefffff, depthTest: false }));
        shape.layers.enable(HIGHLIGHT_LAYER);
        shape.renderOrder = 3;
        const label = makeLabel(pin.local ? 'DU' : 'SPIELER', pin.local ? '#ffe6a3' : '#efffff', pin.local ? 21 : 43, 11);
        label.position.set(0, 9, 0);
        label.material.depthTest = false;
        label.renderOrder = 4;
        const ring = makeGroundRing(shape.material.color);
        ring.position.y = -4;
        group.add(shape, label, ring);
        this.players.add(group);
        marker = { group, shape, ring };
        this.markers.set(pin.id, marker);
      }
      marker.group.position.copy(pinPosition(pin.x, pin.y, pin.z, this.atlas.terrain));
      marker.shape.rotation.y = pin.heading;
    }
  }

  readNpcMarkers(): readonly TacticalNpcMarker[] { return this.renderedNpcs; }

  updateActivities(activities: readonly TacticalActivityMarker[]): void {
    const pins: TacticalBatchPin[] = [];
    const beams: TacticalBatchPin[] = [];
    const eventPins = new Map<string, TacticalBatchPin>();
    for (const { offer, status, personal, events } of activities) {
      const { x, y, z } = offer.position;
      const position = pinPosition(x, y, z, this.atlas.terrain);
      position.y += 3;
      const live = status === 'inProgress';
      pins.push({ id: offer.id, position, scale: live ? 1.65 : 1,
        color: live ? 0xff9a62 : personal ? 0xffedb5 : 0x9caaff });
      if (live) beams.push({ id: offer.id, position, scale: 1, color: 0xff9a62 });
      for (const { id } of events) eventPins.set(id, { id, position, scale: 1, color: 0xff9a62 });
    }
    this.activityPins.update(pins);
    this.beamPins.update(beams);
    this.eventPins.update([...eventPins.values()]);
  }

  updateNpcs(npcs: readonly TacticalNpcMarker[], briefing: boolean): void {
    this.renderedNpcs = [...npcs];
    for (const [id, { group, segment }] of this.npcMarkers) {
      if (!npcs.some(marker => marker.track.npcId === id)) {
        group.removeFromParent();
        segment.removeFromParent();
        disposeTacticalScene(group);
        disposeTacticalScene(segment);
        this.npcMarkers.delete(id);
      }
    }
    for (const { track, route, source, y } of npcs) {
      let marker = this.npcMarkers.get(track.npcId);
      if (!marker) {
        const group = new Group();
        const color = source === 'room' ? '#b9f4ab' : '#9dd7b0';
        const patrol = makeLabel(source === 'room' ? '▶ PATROUILLE' : '▶ LOKALE PATROUILLE', color, source === 'room' ? 45 : 67, 9);
        const idle = makeLabel(source === 'room' ? '◆ WACHE' : '◆ LOKALE WACHE', color, source === 'room' ? 31 : 54, 9);
        for (const label of [patrol, idle]) {
          label.material.depthTest = false;
          label.renderOrder = 5;
          label.position.y = 14;
        }
        const pin = new Mesh(new CircleGeometry(3, 10).rotateX(-Math.PI / 2),
          new MeshBasicMaterial({ color, depthTest: false, depthWrite: false }));
        pin.renderOrder = 4;
        const ring = makeGroundRing(color);
        ring.position.y = -4;
        group.add(pin, patrol, idle, ring);
        const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
        const segment = new LineSegments(geometry, new LineBasicMaterial({ color, depthTest: false, depthWrite: false }));
        segment.frustumCulled = false;
        segment.renderOrder = 2;
        this.npcs.add(group, segment);
        marker = { group, patrol, idle, segment, pin, ring };
        this.npcMarkers.set(track.npcId, marker);
      }
      const { x, z } = track.pose;
      marker.group.position.copy(pinPosition(x, y, z, this.atlas.terrain));
      marker.pin.scale.setScalar(track.action === 'idle' ? 0.7 : 1);
      marker.patrol.visible = briefing && track.action === 'patrol';
      marker.idle.visible = briefing && track.action === 'idle';
      marker.segment.visible = track.segmentIndex !== undefined;
      if (track.segmentIndex === undefined) continue;
      const positions = marker.segment.geometry.getAttribute('position');
      for (let i = 0; i < 2; i++) {
        const point = route.waypoints[track.segmentIndex + i];
        const projected = pinPosition(point.x, y, point.z, this.atlas.terrain);
        positions.setXYZ(i, projected.x, projected.y, projected.z);
      }
      positions.needsUpdate = true;
    }
  }

  setLayer(layer: TacticalLayer, visible: boolean): void {
    this.layers.set(layer, visible);
    const groups: Record<TacticalLayer, { visible: boolean }> = {
      sectors: this.sectors,
      buildings: this.buildings.group,
      editorObjects: this.editorObjectsGroup,
      rooms: this.roomsGroup,
      heatmap: this.heatmap.mesh,
      players: this.players,
      npcs: this.npcs,
      minigames: this.activities,
      events: this.events,
    };
    groups[layer].visible = visible;
    this.compactUpdated = -Infinity;
  }

  applyPreset(preset: TacticalFilterPreset): Record<TacticalLayer, boolean> {
    const state = this.layers.applyPreset(preset);
    for (const [layer, visible] of Object.entries(state) as [TacticalLayer, boolean][]) {
      this.setLayer(layer, visible);
    }
    return state;
  }

  select(id?: string): void {
    if (this.highlighted === id) return;
    this.highlighted = id;
    this.buildings.select(id);
    this.compactUpdated = -Infinity;
  }

  updateRoute(route: RouteView): void { this.route.update(route); }

  pickTerrain(u: number, v: number): Vector3 | undefined {
    this.ray.setFromCamera(new Vector2(u * 2 - 1, 1 - v * 2), this.camera);
    return this.ray.intersectObject(this.terrain, false)[0]?.point;
  }

  pick(u: number, v: number): TacticalIdentity | undefined {
    this.scene.updateMatrixWorld(true);
    this.ray.setFromCamera(new Vector2(u * 2 - 1, 1 - v * 2), this.camera);
    const hits: TacticalIdentity[] = [];
    const probe = (kind: TacticalIdentity['kind'], entityId: string, mesh: Mesh) => {
      if (this.layers.visible(kind) && this.ray.intersectObject(mesh, false).length) hits.push({ kind, entityId });
    };
    for (const entityId of this.eventPins.pick(this.ray)) hits.push({ kind: 'event', entityId });
    for (const entityId of this.activityPins.pick(this.ray)) hits.push({ kind: 'minigame', entityId });
    for (const [id, marker] of this.npcMarkers) probe('npc', id, marker.pin);
    for (const [id, group] of this.markers) probe('player', id, group.shape);
    if (this.layers.visible('editorObject')) {
      const editorHit = this.ray.intersectObjects(this.editorObjectMeshes, false)[0];
      if (editorHit?.object.userData.editorObjectId) {
        hits.push({ kind: 'editorObject', entityId: editorHit.object.userData.editorObjectId });
      }
    }
    if (hits.length) return hits.sort(compareSelection)[0];
    if (this.layers.visible('building')) {
      const match = this.ray.intersectObjects(this.buildings.meshes, false)[0];
      if (match) return { kind: 'building', entityId: match.object.userData.referenceId };
    }
    if (!this.layers.visible('sector')) return undefined;
    const ground = this.ray.intersectObject(this.terrain, false)[0]?.point;
    const sector = ground && this.atlas.sectors.find(({ polygon }) => sectorContains(polygon, ground.x, ground.z));
    return sector ? { kind: 'sector', entityId: sector.id } : undefined;
  }

  /** Converts screen pixel drags into world XZ offsets aligned with the current camera azimuth & elevation. */
  groundOffset(dx: number, dy: number, viewportHeight: number, visibleHeight: number) {
    const scaleX = visibleHeight / Math.max(1, viewportHeight);
    const scaleZ = scaleX / Math.max(0.25, Math.sin(this.currentElevation));
    const cos = Math.cos(this.currentAzimuth);
    const sin = Math.sin(this.currentAzimuth);
    const rx = dx * scaleX;
    const rz = dy * scaleZ;
    return {
      x: rx * cos + rz * sin,
      z: -rx * sin + rz * cos,
    };
  }

  readRenderMetrics() {
    return {
      drawCalls: this.mapDraws,
      bloomDrawCalls: this.bloomDraws,
      compositeDrawCalls: this.compositeDraws,
      terrainCells: this.grid.geometry.instanceCount,
      buildingEdges: this.buildings.edgeCount,
      shadeTreesVisible: Boolean(this.shadeTrees?.visible),
      radarRadius: this.radarRadius.value,
      particlesVisible: this.particles.visible,
      particleClock: this.particleClock.value,
      activityInstances: this.activityPins.visibleCount,
      eventInstances: this.eventPins.visibleCount,
      editorObjects: this.editorObjectMeshes.length,
      heatmapVisible: this.heatmap.mesh.visible,
      azimuthDeg: Number(((this.currentAzimuth * 180) / Math.PI).toFixed(1)),
      elevationDeg: Number(((this.currentElevation * 180) / Math.PI).toFixed(1)),
    };
  }

  setContextLost(lost: boolean): void {
    this.lost = lost;
    if (!lost) this.compactUpdated = -Infinity;
  }

  render(now: number, rect: DOMRect, focus: MapFocus, briefing: boolean, reducedMotion: boolean): void {
    if (this.lost) return;
    const viewport = this.canvasViewport(rect);
    if (!viewport) return;

    this.currentAzimuth = focus.azimuth ?? DEFAULT_AZIMUTH_RAD;
    this.currentElevation = Math.max(
      MIN_ELEVATION_RAD,
      Math.min(MAX_ELEVATION_RAD, focus.elevation ?? DEFAULT_ELEVATION_RAD),
    );

    const r = this.renderer;
    const previousTarget = r.getRenderTarget();
    const cubeFace = r.getActiveCubeFace();
    const mipLevel = r.getActiveMipmapLevel();
    const autoClear = r.autoClear;
    const toneMapping = r.toneMapping;
    const toneMappingExposure = r.toneMappingExposure;
    const scissorTest = r.getScissorTest();
    const clearAlpha = r.getClearAlpha();
    r.getClearColor(this.clearColor);
    r.getViewport(this.viewport);
    r.getScissor(this.scissor);

    const maxEdge = briefing ? 2048 : 384;
    const scale = Math.min(1, maxEdge / Math.max(viewport.width, viewport.height));
    const width = Math.max(1, Math.round(viewport.width * scale));
    const height = Math.max(1, Math.round(viewport.height * scale));
    const target = briefing ? this.briefingMap : this.compactMap;

    try {
      r.autoClear = true;
      r.toneMapping = NoToneMapping;
      r.setScissorTest(false);

      if (briefing || now - this.compactUpdated >= COMPACT_INTERVAL_MS) {
        const animate = briefing && !reducedMotion;
        const pulse = animate ? 0.5 - 0.5 * Math.cos((now % MARKER_PULSE_PERIOD_MS) * Math.PI * 2 / MARKER_PULSE_PERIOD_MS) : 0;
        this.buildings.selectionMarkerLayer.visible = briefing;
        if (this.shadeTrees) this.shadeTrees.visible = briefing;
        this.boundaryOutline.visible = true;
        this.pulsesGroup.visible = animate;
        this.route.animate(now, reducedMotion || !briefing);
        this.activityBeams.visible = briefing && !focus.minimal;
        for (const { ring } of this.markers.values()) {
          updateGroundRing(ring, briefing, 1 + pulse * 0.25, 0.85 - pulse * 0.35);
        }
        for (const { patrol, ring } of this.npcMarkers.values()) {
          updateGroundRing(ring, briefing, patrol.visible ? 1 + pulse * 0.2 : 0.8 + pulse * 0.1,
            patrol.visible ? 0.78 - pulse * 0.25 : 0.6 - pulse * 0.12);
        }
        this.radarRadius.value = animate ? (now % RADAR_PERIOD_MS) / RADAR_PERIOD_MS : -1;
        this.particles.visible = animate;
        this.particleClock.value = (now % PARTICLE_PERIOD_MS) / PARTICLE_PERIOD_MS;
        this.setCamera(focus, width / height);
        this.groupNpcLabels(focus.size, viewport);
        target.setSize(width, height);
        r.setRenderTarget(target);
        this.scene.background = briefing ? BACKGROUND : null;
        if (!briefing) r.setClearColor(0x000000, 0);
        this.mapDraws = this.renderPass(this.scene, this.camera);
        this.scene.background = BACKGROUND;
        if (!briefing) this.compactUpdated = now;
      }

      this.bloomDraws = briefing ? this.renderSeparableBloom(width, height) : 0;

      r.setRenderTarget(null);
      r.setViewport(viewport.x, viewport.y, viewport.width, viewport.height);
      r.setScissor(viewport.x, viewport.y, viewport.width, viewport.height);
      r.setScissorTest(true);
      this.uniforms.mapColor.value = target.texture;
      this.uniforms.glow.value = briefing ? 0.42 : 0;
      this.uniforms.scanOffset.value = briefing && !reducedMotion ? (now % 16000) * Math.PI / 8000 : 0;
      this.uniforms.scanWeight.value = briefing ? 0.045 : 0.0;
      this.uniforms.outputAlpha.value = briefing ? 1 : (focus.compactAlpha ?? 0.45);
      if (briefing) r.clear(true, true, true);
      this.compositeDraws = this.renderPass(this.compositeScene, this.compositeCamera);
    } finally {
      r.setRenderTarget(null);
      r.setViewport(this.viewport);
      r.setScissor(this.scissor);
      r.setScissorTest(scissorTest);
      r.setClearColor(this.clearColor, clearAlpha);
      r.setRenderTarget(previousTarget, cubeFace, mipLevel);
      r.autoClear = autoClear;
      r.toneMapping = toneMapping;
      r.toneMappingExposure = toneMappingExposure;
    }
  }

  dispose(): void {
    this.removeMarkers();
    this.activityPins.dispose();
    this.beamPins.dispose();
    this.eventPins.dispose();
    this.heatmap.dispose();
    disposeTacticalScene(this.editorObjectsGroup);
    disposeTacticalScene(this.roomsGroup);
    disposeTacticalScene(this.pulsesGroup);
    const maskTex = this.grid.material.uniforms.boundaryMask?.value;
    if (maskTex && typeof maskTex.dispose === 'function') maskTex.dispose();
    disposeTacticalScene(this.scene);
    disposeTacticalScene(this.blurScene);
    disposeTacticalScene(this.compositeScene);
    this.compactMap.dispose();
    this.briefingMap.dispose();
    this.highlights.dispose();
    this.blurTemp.dispose();
  }

  private renderSeparableBloom(width: number, height: number): number {
    const h = Math.min(256, Math.max(1, Math.round(height / 3)));
    const w = Math.min(448, Math.max(1, Math.round(h * width / height)));
    this.highlights.setSize(w, h);
    this.blurTemp.setSize(w, h);
    const mask = this.camera.layers.mask;
    this.camera.layers.set(HIGHLIGHT_LAYER);
    this.scene.background = BLACK;
    let draws = 0;
    try {
      this.renderer.setRenderTarget(this.highlights);
      draws += this.renderPass(this.scene, this.camera);

      // Horizontal Gaussian pass
      this.blurUniforms.source.value = this.highlights.texture;
      this.blurUniforms.direction.value.set(1.2 / w, 0);
      this.renderer.setRenderTarget(this.blurTemp);
      draws += this.renderPass(this.blurScene, this.blurCamera);

      // Vertical Gaussian pass back into highlights
      this.blurUniforms.source.value = this.blurTemp.texture;
      this.blurUniforms.direction.value.set(0, 1.2 / h);
      this.renderer.setRenderTarget(this.highlights);
      draws += this.renderPass(this.blurScene, this.blurCamera);
      return draws;
    } finally {
      this.scene.background = BACKGROUND;
      this.camera.layers.mask = mask;
    }
  }

  private groupNpcLabels(visibleHeight: number, viewport: Viewport): void {
    if (!this.npcs.visible || visibleHeight < 320) return;
    const cells = new Set<string>();
    const markers = [...this.npcMarkers.entries()].sort(([a], [b]) => a.localeCompare(b, 'en'));
    for (const [, { group, patrol, idle }] of markers) {
      const label = patrol.visible ? patrol : idle;
      if (!label.visible) continue;
      const point = this.labelPoint.copy(group.position).add(label.position).project(this.camera);
      const cell = `${Math.floor((point.x + 1) * viewport.width / 136)}:${Math.floor((point.y + 1) * viewport.height / 44)}`;
      if (cells.has(cell)) label.visible = false;
      else cells.add(cell);
    }
  }

  private setCamera({ x, z, size }: MapFocus, aspect: number): void {
    this.camera.left = -size * aspect / 2;
    this.camera.right = size * aspect / 2;
    this.camera.top = size / 2;
    this.camera.bottom = -size / 2;
    const horiz = Math.cos(this.currentElevation) * DEFAULT_CAMERA_DISTANCE;
    const vert = Math.sin(this.currentElevation) * DEFAULT_CAMERA_DISTANCE;
    this.camera.position.set(
      x + Math.sin(this.currentAzimuth) * horiz,
      this.datum + vert,
      z + Math.cos(this.currentAzimuth) * horiz,
    );
    this.camera.lookAt(this.cameraTarget.set(x, this.datum, z));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private canvasViewport(rect: DOMRect): Viewport | undefined {
    const canvas = this.renderer.domElement.getBoundingClientRect();
    if (!canvas.width || !canvas.height) return undefined;
    this.renderer.getSize(this.size);
    const left = Math.max(rect.left, canvas.left), right = Math.min(rect.right, canvas.right);
    const top = Math.max(rect.top, canvas.top), bottom = Math.min(rect.bottom, canvas.bottom);
    if (right <= left || bottom <= top) return undefined;
    return {
      x: (left - canvas.left) * this.size.x / canvas.width,
      y: (canvas.bottom - bottom) * this.size.y / canvas.height,
      width: (right - left) * this.size.x / canvas.width,
      height: (bottom - top) * this.size.y / canvas.height,
    };
  }

  private renderPass(scene: Scene, camera: OrthographicCamera): number {
    this.renderer.info.reset();
    this.renderer.render(scene, camera);
    return this.renderer.info.render.calls;
  }

  private removeMarkers(): void {
    for (const [id, marker] of this.markers) this.removeMarker(id, marker);
  }

  private removeMarker(id: string, { group }: PlayerVisual): void {
    group.removeFromParent();
    disposeTacticalScene(group);
    this.markers.delete(id);
  }
}
