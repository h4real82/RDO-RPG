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
  private readonly markerLayer = new Group();
  private readonly markers = new Map<string, PlayerVisual>();
  private readonly npcMarkers = new Map<string, {
    group: Group; patrol: ReturnType<typeof makeLabel>; idle: ReturnType<typeof makeLabel>;
    pin: Mesh; ring: GroundRing; segment: LineSegments;
  }>();
  private renderedNpcs: readonly TacticalNpcMarker[] = [];
  private readonly activityMarkers = new Map<string, ActivityVisual>();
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
    this.particles = makeDataParticles(atlas.terrain, this.particleClock);
    this.terrain = makeTerrain(atlas.terrain, this.radarRadius);
    this.scene.add(
      this.terrain, makeRoads(atlas.terrain, roadTargets),
      this.sectors, this.buildings.group, this.route.group, this.markerLayer, this.particles,
    );
    this.shadeTrees = makeShadeTrees(atlas.shadeTrees);
    if (this.shadeTrees) this.scene.add(this.shadeTrees);
