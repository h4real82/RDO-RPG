import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  NoToneMapping, OrthographicCamera, PlaneGeometry, Raycaster, Scene,
  ShaderMaterial, Shape, ShapeGeometry, Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { TacticalPlayerPin } from '@rdo-rpg/shared';
import type { RoadTarget } from '../player/RoadRecovery';
import {
  disposeTacticalScene, HIGHLIGHT_LAYER, makeLabel, makeProxies, makeRoads, makeSectors, makeTerrain, pinPosition,
  type ResolvedAtlas,
} from './TacticalMapGeometry';
import { compositeFragment, compositeVertex } from './shaders/TacticalShaders';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import type { TacticalActivityMarker } from './TacticalActivityLayer';

const BACKGROUND = new Color(0x07141e);
const BLACK = new Color(0);
const COMPACT_INTERVAL_MS = 100;
const CAMERA_Z = 275;
const CAMERA_Y = 650;

interface MapFocus { x: number; z: number; size: number }
interface Viewport { x: number; y: number; width: number; height: number }
type AtlasWithTerrain = ResolvedAtlas & { terrain: NonNullable<ResolvedAtlas['terrain']> };

function playerShape(local: boolean): ShapeGeometry {
  return new ShapeGeometry(new Shape(local
    ? [new Vector2(0, 5), new Vector2(-4, -3), new Vector2(0, -1), new Vector2(4, -3)]
    : [new Vector2(0, 4), new Vector2(-3, 0), new Vector2(0, -4), new Vector2(3, 0)])).rotateX(-Math.PI / 2);
}

export class TacticalMapRenderer {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 1500);
  private readonly compositeScene = new Scene();
  private readonly compositeCamera = new OrthographicCamera(-1, 1, 1, -1, .1, 2);
  private readonly compactMap = new WebGLRenderTarget(1, 1);
  private readonly briefingMap = new WebGLRenderTarget(1, 1);
  private readonly highlights = new WebGLRenderTarget(1, 1);
  private readonly uniforms = {
    mapColor: { value: this.compactMap.texture },
    highlights: { value: this.highlights.texture },
    glowStep: { value: new Vector2() },
    glow: { value: 0 },
    scanOffset: { value: 0 },
    scanWeight: { value: 0 },
  };
  private readonly sectors: Group;
  private readonly buildings: ReturnType<typeof makeProxies>;
  private readonly markerLayer = new Group();
  private readonly markers = new Map<string, Group>();
  private readonly npcMarkers = new Map<string, {
    group: Group; patrol: ReturnType<typeof makeLabel>; idle: ReturnType<typeof makeLabel>;
    pin: Mesh; segment: LineSegments;
  }>();
  private renderedNpcs: readonly TacticalNpcMarker[] = [];
  private readonly activityMarkers = new Map<string, { mesh: Mesh<CircleGeometry, MeshBasicMaterial>; label: string }>();
  private readonly datum: number;
  private readonly viewport = new Vector4();
  private readonly scissor = new Vector4();
  private readonly clearColor = new Color();
  private readonly size = new Vector2();
  private readonly ray = new Raycaster();
  private readonly cameraTarget = new Vector3();
  private compactUpdated = -Infinity;
  private generation = -1;
  private lost = false;

  constructor(private readonly renderer: WebGLRenderer, private readonly atlas: AtlasWithTerrain, roadTargets: readonly RoadTarget[]) {
    const heights = atlas.terrain.heights.filter((height): height is number => height != null);
    this.datum = (Math.min(...heights) + Math.max(...heights)) / 2;
    this.scene.background = BACKGROUND;
    this.sectors = makeSectors(atlas.terrain, atlas.sectors);
    this.buildings = makeProxies(atlas);
    this.scene.add(makeTerrain(atlas.terrain), makeRoads(atlas.terrain, roadTargets), this.sectors, this.buildings.group, this.markerLayer);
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
        marker = new Group();
        const shape = new Mesh(playerShape(pin.local), new MeshBasicMaterial({ color: pin.local ? 0xffe6a3 : 0xefffff, depthTest: false }));
        shape.layers.enable(HIGHLIGHT_LAYER);
        shape.renderOrder = 3;
        const label = makeLabel(pin.local ? 'DU' : 'SPIELER', pin.local ? '#ffe6a3' : '#efffff', pin.local ? 21 : 43, 11);
        label.position.set(0, 9, 0);
        label.material.depthTest = false;
        label.renderOrder = 4;
        marker.add(shape, label);
        this.markerLayer.add(marker);
        this.markers.set(pin.id, marker);
      }
      marker.position.copy(pinPosition(pin.x, pin.y, pin.z, this.atlas.terrain));
      marker.children[0].rotation.y = pin.heading;
    }
  }

  readNpcMarkers(): readonly TacticalNpcMarker[] { return this.renderedNpcs; }

  updateActivities(activities: readonly TacticalActivityMarker[]): void {
    const ids = new Set(activities.map(({ offer }) => offer.id));
    for (const [id, { mesh }] of this.activityMarkers) {
      if (ids.has(id)) continue;
      mesh.removeFromParent();
      disposeTacticalScene(mesh);
      this.activityMarkers.delete(id);
    }
    for (const { offer, status, personal, events } of activities) {
      let marker = this.activityMarkers.get(offer.id);
      if (!marker) {
        const mesh = new Mesh(new CircleGeometry(2.5, 4).rotateX(-Math.PI / 2),
          new MeshBasicMaterial({ depthTest: false, depthWrite: false }));
        mesh.renderOrder = 6;
        mesh.userData.activityId = offer.id;
        const { x, y, z } = offer.position;
        mesh.position.copy(pinPosition(x, y, z, this.atlas.terrain));
        mesh.position.y += 3;
        this.markerLayer.add(mesh);
        marker = { mesh, label: '' };
        this.activityMarkers.set(offer.id, marker);
      }
      const live = events.length > 0 || status === 'inProgress';
      marker.mesh.scale.setScalar(live ? 1.65 : 1);
      marker.mesh.material.color.set(live ? 0xff9a62 : personal ? 0xffedb5 : 0x9caaff);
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

  activityLabel(id: string): string | undefined { return this.activityMarkers.get(id)?.label; }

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
        group.add(pin, patrol, idle);
        const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
        const segment = new LineSegments(geometry, new LineBasicMaterial({ color, depthTest: false, depthWrite: false }));
        segment.frustumCulled = false;
        segment.renderOrder = 2;
        this.markerLayer.add(group, segment);
        marker = { group, patrol, idle, segment, pin };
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

  setLayer(layer: string, visible: boolean): void {
    if (layer === 'sectors') this.sectors.visible = visible;
    if (layer === 'buildings') this.buildings.group.visible = visible;
    this.compactUpdated = -Infinity;
  }

  select(id?: string): void {
    this.buildings.select(id);
    this.compactUpdated = -Infinity;
  }

  pick(u: number, v: number): { activityId?: string; referenceId?: string; label: string } | undefined {
    this.ray.setFromCamera(new Vector2(u * 2 - 1, 1 - v * 2), this.camera);
    const activity = this.ray.intersectObjects(Array.from(this.activityMarkers.values(), marker => marker.mesh), false)[0];
    if (activity) {
      const activityId = activity.object.userData.activityId as string;
      return { activityId, label: this.activityLabel(activityId) ?? '' };
    }
    if (!this.buildings.group.visible) return undefined;
    const match = this.ray.intersectObjects(this.buildings.meshes, false)[0];
    if (!match) return undefined;
    const { referenceId, label } = match.object.userData;
    return { referenceId, label };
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
        this.setCamera(focus, width / height);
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

  private removeMarker(id: string, marker: Group): void {
    this.markerLayer.remove(marker);
    disposeTacticalScene(marker);
    this.markers.delete(id);
  }

  private removeMarkers(): void {
    for (const [id, marker] of this.markers) this.removeMarker(id, marker);
  }
}
