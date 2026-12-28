import type { WebGLRenderer } from 'three';
import type { Position } from '../buildings/BuildingTypes';
import { routeLabel } from './RouteState';
import type { TacticalRouteNavigation } from './TacticalRouteNavigation';
import type { RoadTarget } from '../player/RoadRecovery';
import type { ResolvedAtlas } from './TacticalMapGeometry';
import { TacticalMapRenderer } from './TacticalMapRenderer';
import { TacticalMapView } from './TacticalMapView';
import type { TacticalSessionPort } from './TacticalSessionPort';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import { buildInspectorObjects, type TacticalObject } from './TacticalInspector';
import { compareSelection, reconcileSelection, selectionKey, type TacticalIdentity } from './TacticalSelection';
import type { TacticalActivityMarker } from './TacticalActivityLayer';

interface TacticalOptions {
  root: HTMLElement;
  renderer: WebGLRenderer;
  atlas?: ResolvedAtlas;
  roadTargets: readonly RoadTarget[];
  session: TacticalSessionPort;
  readNpcs(): readonly TacticalNpcMarker[];
  readActivities(): readonly TacticalActivityMarker[];
  canOpen(): boolean;
  capture(): void;
  reducedMotion(): boolean;
  route?: TacticalRouteNavigation;
  position?(): Position;
  updateRouteHud?(text: string, status: string): void;
}

export class TacticalMapController {
  private readonly view: TacticalMapView;
  private readonly map?: TacticalMapRenderer;
  private readonly briefing = { x: 0, z: 0, size: 560 };
  private readonly compact = { x: 0, z: 0, size: 124 };
  private readonly centre = { x: 0, z: 0 };
  private readonly motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  private sampledAt = -Infinity;
  private lastBriefing = false;
  private selected?: TacticalIdentity;
  private generation?: number;
  private players: ReturnType<TacticalSessionPort['read']>['players'] = [];
  private activities: readonly TacticalActivityMarker[] = [];
  private objects = new Map<string, TacticalObject>();
  private readonly bounds?: { minX: number; minZ: number; maxX: number; maxZ: number };

  constructor(private readonly options: TacticalOptions) {
    const { root, renderer, atlas, roadTargets } = options;
    if (atlas?.terrain) {
      const { origin: [minX, minZ], step, columns, rows } = atlas.terrain;
      const maxX = minX + (columns - 1) * step, maxZ = minZ + (rows - 1) * step;
      this.bounds = { minX, minZ, maxX, maxZ };
      this.centre.x = this.briefing.x = this.compact.x = (minX + maxX) / 2;
      this.centre.z = this.briefing.z = this.compact.z = (minZ + maxZ) / 2;
      this.map = new TacticalMapRenderer(renderer, { ...atlas, terrain: atlas.terrain }, roadTargets);
    }
    this.view = new TacticalMapView(root, renderer.domElement, {
      canOpen: options.canOpen,
      capture: options.capture,
      pan: (x, y) => this.pan(x, y),
      zoom: (factor, x, y) => this.zoom(factor, x, y),
      pick: (x, y) => this.pick(x, y),
      clearRoute: () => options.route?.state.clear(),
      toggleLayer: (layer, visible) => {
        this.map?.setLayer(layer, visible);
        this.rebuildInspector();
      },
      inspect: key => this.select(this.objects.get(key)),
      routeSelection: () => this.routeSelection(),
      routeCentre: (x, y) => this.pick(x, y, true),
    });
    if (!this.map) this.view.setUnavailable();
  }

  get isOpen(): boolean { return this.view.isOpen; }
  readRenderMetrics() { return this.map?.readRenderMetrics(); }
  readRoute() { return this.options.route?.state.read(); }
  readNpcMarkers(): readonly TacticalNpcMarker[] { return this.map?.readNpcMarkers() ?? []; }

  render(now: number): void {
    const briefing = this.view.isOpen;
    const reduced = this.options.reducedMotion() || !!this.motionPreference?.matches;
    this.view.setReducedMotion(reduced);
    const map = this.map;
    if (!map) return;
    map.setContextLost(this.view.graphicsLost);
    if (this.view.graphicsLost) return;
    const sample = briefing !== this.lastBriefing || now - this.sampledAt >= 100;
    if (sample) {
      const { players, generation, scope, status } = this.options.session.read();
      const route = this.options.route;
      const position = this.options.position?.();
      if (route && position) {
        route.state.update(scope && { room: scope.roomId, generation, profile: scope.profileRevisionId,
          geometry: route.geometry, ready: status === 'ready', streamingRevision: route.readyRevision() }, position, now, route.recheck);
        const snapshot = route.state.read();
        const text = routeLabel(snapshot);
        this.view.setRoute(text, snapshot.status);
        this.options.updateRouteHud?.(text, snapshot.status);
        map.updateRoute(snapshot);
      }
      const local = players.find(pin => pin.local);
      this.compact.x = local?.x ?? this.centre.x;
      this.compact.z = local?.z ?? this.centre.z;
      this.players = players;
      this.activities = this.options.readActivities();
      map.updatePlayers(this.players, generation);
      map.updateActivities(this.activities);
      if (generation !== this.generation) this.selected = undefined;
      this.generation = generation;
      this.lastBriefing = briefing;
      this.sampledAt = now;
    }
    if (briefing || sample) {
      const npcs = this.options.readNpcs();
      map.updateNpcs(npcs, briefing);
      if (sample) this.rebuildInspector();
    }
    const rect = this.view.surface.getBoundingClientRect();
    const focus = briefing ? { ...this.briefing, size: this.briefingHeight(rect) } : this.compact;
    map.render(now, rect, focus, briefing, reduced);
  }

  dispose(): void {
    try { this.view.dispose(); }
    finally { this.map?.dispose(); }
  }

  private pan(dx: number, dy: number): void {
    const bounds = this.bounds;
    if (!this.map || !bounds) return;
    const rect = this.view.surface.getBoundingClientRect();
    const { x, z } = this.map.groundOffset(dx, dy, Math.max(rect.height, 1), this.briefingHeight(rect));
    this.briefing.x = Math.min(bounds.maxX, Math.max(bounds.minX, this.briefing.x + x));
    this.briefing.z = Math.min(bounds.maxZ, Math.max(bounds.minZ, this.briefing.z + z));
  }

  private briefingHeight(rect: DOMRect): number {
    // Fit the atlas on narrow screens while retaining the user's zoom ratio on resize.
    return this.briefing.size * Math.max(1, .83 * rect.height / Math.max(1, rect.width));
  }

  private zoom(factor: number, x?: number, y?: number): void {
    const before = this.briefing.size;
    this.briefing.size = Math.min(880, Math.max(50, before / factor));
    if (x != null && y != null) {
      const rect = this.view.surface.getBoundingClientRect();
      const shift = before / this.briefing.size - 1;
      this.pan((x - rect.left - rect.width / 2) * shift, (y - rect.top - rect.height / 2) * shift);
    }
  }

  private pick(x: number, y: number, routeCentre = false): void {
    const rect = this.view.surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (this.view.graphicsLost) return;
    const u = (x - rect.left) / rect.width, v = (y - rect.top) / rect.height;
    this.select(this.map?.pick(u, v));
    if (!routeCentre && this.selected) return;
    const state = this.options.route?.state;
    const position = this.options.position?.();
    if (!state || !position) return;
    const point = this.map?.pickTerrain(u, v);
    state.select(point ? { kind: 'terrain', point: { x: point.x, y: point.y, z: point.z }, label: 'Geländeziel' }
      : { kind: 'unavailable', label: 'Geländeziel' }, position, performance.now());
  }

  private routeSelection(): void {
    const target = this.selected && this.objects.get(selectionKey(this.selected))?.route;
    const position = this.options.position?.();
    if (target && position) this.options.route?.state.select({ kind: 'building', ...target }, position, performance.now());
  }

  private select(identity?: TacticalIdentity): void {
    this.selected = identity && { kind: identity.kind, entityId: identity.entityId };
    this.refreshInspector();
  }

  private rebuildInspector(): void {
    const { atlas } = this.options;
    if (!atlas || !this.map) return;
    this.objects = buildInspectorObjects(atlas, this.map.proxyIds, this.players, this.map.readNpcMarkers(),
      this.activities, this.map.layers.visible('event'));
    this.refreshInspector();
  }

  private refreshInspector(): void {
    const map = this.map;
    if (!map) return;
    const selected = reconcileSelection(this.selected, this.objects, kind => map.layers.visible(kind));
    if (!selected) this.selected = undefined;
    map.select(this.selected?.kind === 'building' ? this.selected.entityId : undefined);
    const visible = [...this.objects.values()].filter(item => map.layers.visible(item.kind)).sort(compareSelection);
    this.view.setObjects(visible, selected, Boolean(this.options.route));
  }
}
