import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  NoToneMapping, OrthographicCamera, PlaneGeometry, Raycaster, RingGeometry, Scene,
  ShaderMaterial, Shape, ShapeGeometry, Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { TacticalPlayerPin } from '@rdo-rpg/shared';
import type { RoadTarget } from '../player/RoadRecovery';
import {
  disposeTacticalScene, HIGHLIGHT_LAYER, makeDataParticles, makeLabel, makeProxies, makeRoads, makeSectors, makeShadeTrees, makeTerrain, pinPosition,
  type ResolvedAtlas,
} from './TacticalMapGeometry';
import { compositeFragment, compositeVertex } from './shaders/TacticalShaders';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import type { TacticalActivityMarker } from './TacticalActivityLayer';
import { TacticalRouteLayer } from './TacticalRouteLayer';
import { TacticalLayerControls, type TacticalLayer } from './TacticalLayerControls';
import { compareSelection, sectorContains, type TacticalIdentity } from './TacticalSelection';
import type { RouteView } from './RouteState';

const BACKGROUND = new Color(0x07141e);
const BLACK = new Color(0);
const COMPACT_INTERVAL_MS = 100;
const RADAR_PERIOD_MS = 6400;
const PARTICLE_PERIOD_MS = 5000;
const MARKER_PULSE_PERIOD_MS = 2400;
const ACTIVITY_BEAM_HEIGHT = 76;
const LIVE_ACTIVITY_COLOR = 0xff9a62;
const CAMERA_Z = 275;
const CAMERA_Y = 650;

interface MapFocus { x: number; z: number; size: number }
interface Viewport { x: number; y: number; width: number; height: number }
type AtlasWithTerrain = ResolvedAtlas & { terrain: NonNullable<ResolvedAtlas['terrain']> };
type GroundRing = Mesh<RingGeometry, MeshBasicMaterial>;
interface PlayerVisual {
  group: Group;
  shape: Mesh<ShapeGeometry, MeshBasicMaterial>;
  ring: GroundRing;
}
interface ActivityVisual {
  group: Group;
  mesh: Mesh<CircleGeometry, MeshBasicMaterial>;
  ring: GroundRing;
  beam: Mesh<CylinderGeometry, MeshBasicMaterial>;
  live: boolean;
  label: string;
}

function playerShape(local: boolean): ShapeGeometry {
  return new ShapeGeometry(new Shape(local
    ? [new Vector2(0, 5), new Vector2(-4, -3), new Vector2(0, -1), new Vector2(4, -3)]
    : [new Vector2(0, 4), new Vector2(-3, 0), new Vector2(0, -4), new Vector2(3, 0)])).rotateX(-Math.PI / 2);
}

function makeGroundRing(color?: Color | string): GroundRing {
  const ring = new Mesh(new RingGeometry(5, 6.4, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: color ?? 0xffffff, transparent: true, depthTest: false, depthWrite: false }));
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
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 1500);
  private readonly compositeScene = new Scene();
  private readonly compositeCamera = new OrthographicCamera(-1, 1, 1, -1, .1, 2);
  private readonly compactMap = new WebGLRenderTarget(1, 1);
  private readonly briefingMap = new WebGLRenderTarget(1, 1);
  private readonly highlights = new WebGLRenderTarget(1, 1);
  private readonly radarRadius = { value: -1 };
  private readonly particleClock = { value: 0 };
  private readonly uniforms = {
    mapColor: { value: this.compactMap.texture },
    highlights: { value: this.highlights.texture },
    glowStep: { value: new Vector2() },
    glow: { value: 0 },
    scanOffset: { value: 0 },
    scanWeight: { value: 0 },
  };
  private readonly sectors: Group;
  private readonly terrain: Mesh;
  private readonly route = new TacticalRouteLayer();
  private readonly buildings: ReturnType<typeof makeProxies>;
  private readonly shadeTrees: ReturnType<typeof makeShadeTrees>;
  private readonly particles: ReturnType<typeof makeDataParticles>;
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
  private readonly activityMarkers = new Map<string, ActivityVisual>();
  private readonly eventMarkers = new Map<string, Mesh>();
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

  constructor(private readonly renderer: WebGLRenderer, private readonly atlas: AtlasWithTerrain, roadTargets: readonly RoadTarget[]) {
    const heights = atlas.terrain.heights.filter((height): height is number => height != null);
    this.datum = (Math.min(...heights) + Math.max(...heights)) / 2;
    this.scene.background = BACKGROUND;
    this.sectors = makeSectors(atlas.terrain, atlas.sectors);
    this.buildings = makeProxies(atlas);
    this.particles = makeDataParticles(atlas.terrain, this.particleClock);
    this.terrain = makeTerrain(atlas.terrain, this.radarRadius);
    this.scene.add(
      this.terrain, makeRoads(atlas.terrain, roadTargets),
      this.sectors, this.buildings.group, this.route.group, this.players, this.npcs, this.activities, this.events, this.particles,
    );
    this.shadeTrees = makeShadeTrees(atlas.shadeTrees);
    if (this.shadeTrees) this.scene.add(this.shadeTrees);
    this.proxyIds = new Set(this.buildings.meshes.map(mesh => mesh.userData.referenceId));
    const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      vertexShader: compositeVertex, fragmentShader: compositeFragment, uniforms: this.uniforms,
      depthWrite: false, depthTest: false, toneMapped: false,
    }));
    quad.frustumCulled = false;
    this.compositeScene.add(quad);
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
    const ids = new Set(activities.map(({ offer }) => offer.id));
    for (const [id, { group }] of this.activityMarkers) {
      if (ids.has(id)) continue;
      group.removeFromParent();
      disposeTacticalScene(group);
      this.activityMarkers.delete(id);
    }
    for (const { offer, status, personal, events } of activities) {
      let marker = this.activityMarkers.get(offer.id);
      if (!marker) {
        const group = new Group();
        const mesh = new Mesh(new CircleGeometry(2.5, 4).rotateX(-Math.PI / 2),
          new MeshBasicMaterial({ depthTest: false, depthWrite: false }));
        mesh.renderOrder = 6;
        mesh.userData.activityId = offer.id;
        mesh.position.y = 7;
        const ring = makeGroundRing();
        const beam = new Mesh(new CylinderGeometry(1.3, 2.6, ACTIVITY_BEAM_HEIGHT, 8),
          new MeshBasicMaterial({ color: LIVE_ACTIVITY_COLOR, transparent: true, opacity: .9, depthTest: false, depthWrite: false }));
        beam.position.y = ACTIVITY_BEAM_HEIGHT / 2;
        beam.renderOrder = 4;
        beam.visible = false;
        beam.layers.enable(HIGHLIGHT_LAYER);
        const { x, y, z } = offer.position;
        group.position.copy(pinPosition(x, y, z, this.atlas.terrain));
        group.position.y -= 4;
        group.add(mesh, ring, beam);
        this.activities.add(group);
        marker = { group, mesh, ring, beam, live: false, label: '' };
        this.activityMarkers.set(offer.id, marker);
      }
      const live = events.length > 0 || status === 'inProgress';
      marker.live = live;
      marker.mesh.scale.setScalar(live ? 1.65 : 1);
      marker.mesh.material.color.set(live ? LIVE_ACTIVITY_COLOR : personal ? 0xffedb5 : 0x9caaff);
      marker.ring.material.color.copy(marker.mesh.material.color);
      const parts = [offer.label];
      if (offer.catalogAvailable) parts.push('Spielangebot');
      if (status === 'inProgress') parts.push('Runde läuft im Raum');
      if (status === 'available') parts.push('Raum-Lobby verfügbar');
      if (status === 'unavailable') parts.push('Raum nicht verfügbar');
      if (personal) parts.push('Dein Spiel ist geöffnet');
      if (events.length) parts.push('Aktives Raumereignis');
      marker.label = parts.join(' · ');
    }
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
      marker.pin.scale.setScalar(track.action === 'idle' ? .7 : 1);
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
    const groups = { sectors: this.sectors, buildings: this.buildings.group, players: this.players,
      npcs: this.npcs, minigames: this.activities, events: this.events };
    groups[layer].visible = visible;
    this.compactUpdated = -Infinity;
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
    for (const [id, mesh] of this.eventMarkers) probe('event', id, mesh);
    for (const [id, mesh] of this.activityMarkers) probe('minigame', id, mesh);
    for (const [id, marker] of this.npcMarkers) probe('npc', id, marker.pin);
    for (const [id, group] of this.markers) probe('player', id, group.children[0] as Mesh);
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

  groundOffset(dx: number, dy: number, viewportHeight: number, visibleHeight: number) {
    return { x: dx * visibleHeight / viewportHeight, z: dy * visibleHeight / (viewportHeight * Math.cos(Math.atan2(CAMERA_Z, CAMERA_Y))) };
  }

  setContextLost(lost: boolean): void {
    if (lost !== this.lost) {
      this.lost = lost;
      this.compactUpdated = -Infinity;
    }
  }

  render(now: number, rect: DOMRect, focus: MapFocus, briefing: boolean, reducedMotion: boolean): void {
    const r = this.renderer;
    const viewport = this.canvasViewport(rect);
    if (!viewport || this.lost) return;
    const ratio = r.getPixelRatio();
    const dpr = Math.min(ratio, 1.5);
    const target = briefing ? this.briefingMap : this.compactMap;
    const width = Math.max(1, Math.round(viewport.width * dpr)), height = Math.max(1, Math.round(viewport.height * dpr));
    const refresh = briefing || now - this.compactUpdated >= COMPACT_INTERVAL_MS || target.width !== width || target.height !== height;

    r.getViewport(this.viewport);
    r.getScissor(this.scissor);
    r.getClearColor(this.clearColor);
    const clearAlpha = r.getClearAlpha(), scissorTest = r.getScissorTest();
    const { autoClear, toneMapping, toneMappingExposure } = r;
    const previousTarget = r.getRenderTarget(), cubeFace = r.getActiveCubeFace(), mipLevel = r.getActiveMipmapLevel();
    try {
      r.autoClear = false;
      r.toneMapping = NoToneMapping;
      r.toneMappingExposure = 1;
      if (refresh) {
        this.buildings.selectionMarkerLayer.visible = briefing;
        if (this.shadeTrees) this.shadeTrees.visible = briefing;
        const animate = briefing && !reducedMotion;
        const phase = (now % MARKER_PULSE_PERIOD_MS) / MARKER_PULSE_PERIOD_MS;
        const pulse = animate ? (1 - Math.cos(phase * Math.PI * 2)) / 2 : 0;
        for (const { ring } of this.markers.values()) {
          updateGroundRing(ring, briefing, 1 + pulse * .2, .78 - pulse * .25);
        }
        for (const { ring, patrol } of this.npcMarkers.values()) {
          updateGroundRing(ring, briefing, patrol.visible ? 1 + pulse * .2 : .8 + pulse * .1,
            patrol.visible ? .78 - pulse * .25 : .6 - pulse * .12);
        }
        for (const { ring, beam, live } of this.activityMarkers.values()) {
          updateGroundRing(ring, briefing, 1 + pulse * (live ? .3 : .14), live ? .78 - pulse * .32 : .48 - pulse * .15);
          beam.visible = briefing && live;
        }
        this.radarRadius.value = animate ? (now % RADAR_PERIOD_MS) / RADAR_PERIOD_MS : -1;
        this.particles.visible = animate;
        this.particleClock.value = (now % PARTICLE_PERIOD_MS) / PARTICLE_PERIOD_MS;
        this.setCamera(focus, width / height);
        this.groupNpcLabels(focus.size, viewport);
        target.setSize(width, height);
        r.setRenderTarget(target);
        // Scene.background supplies clear color, including where the terrain mask has holes.
        r.render(this.scene, this.camera);
        if (!briefing) this.compactUpdated = now;
      }
      if (briefing) this.renderHighlights(width, height);

      r.setRenderTarget(null);
      r.setViewport(viewport.x, viewport.y, viewport.width, viewport.height);
      r.setScissor(viewport.x, viewport.y, viewport.width, viewport.height);
      r.setScissorTest(true);
      this.uniforms.mapColor.value = target.texture;
      this.uniforms.glow.value = briefing ? .23 : 0;
      this.uniforms.scanOffset.value = briefing && !reducedMotion ? (now % 16000) * Math.PI / 8000 : 0;
      this.uniforms.scanWeight.value = briefing ? .055 : .025;
      if (briefing) r.clear(true, true, true);
      r.render(this.compositeScene, this.compositeCamera);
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
    disposeTacticalScene(this.scene);
    disposeTacticalScene(this.compositeScene);
    this.compactMap.dispose();
    this.briefingMap.dispose();
    this.highlights.dispose();
  }

  private renderHighlights(width: number, height: number): void {
    const h = Math.min(256, Math.max(1, Math.round(height / 4)));
    const w = Math.min(384, Math.max(1, Math.round(h * width / height)));
    this.highlights.setSize(w, h);
    const mask = this.camera.layers.mask;
    this.camera.layers.set(HIGHLIGHT_LAYER);
    this.scene.background = BLACK;
    try {
      this.renderer.setRenderTarget(this.highlights);
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.scene.background = BACKGROUND;
      this.camera.layers.mask = mask;
    }
    this.uniforms.glowStep.value.set(1 / w, 1 / h);
  }

  private groupNpcLabels(visibleHeight: number, viewport: Viewport): void {
    if (!this.npcs.visible || visibleHeight < 320) return;
    // At overview zoom one caption represents nearby pins. Their identities and pick meshes stay independent.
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
    this.camera.position.set(x, this.datum + CAMERA_Y, z + CAMERA_Z);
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

  private removeMarker(id: string, { group }: PlayerVisual): void {
    this.players.remove(group);
    disposeTacticalScene(group);
    this.markers.delete(id);
  }

  private removeMarkers(): void {
    for (const [id, marker] of this.markers) this.removeMarker(id, marker);
  }
}
