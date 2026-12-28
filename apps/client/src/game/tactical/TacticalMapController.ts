import type { WebGLRenderer } from 'three';
import type { Position } from '../buildings/BuildingTypes';
import { DEFAULT_HUD_MINIMAP_SETTINGS, type HudMinimapSettings } from '../../app/AppSettings';
import { routeLabel } from './RouteState';
import type { TacticalRouteNavigation } from './TacticalRouteNavigation';
import type { RoadTarget } from '../player/RoadRecovery';
import type { ResolvedAtlas } from './TacticalMapGeometry';
import {
  DEFAULT_AZIMUTH_RAD,
  DEFAULT_ELEVATION_RAD,
  TacticalMapRenderer,
} from './TacticalMapRenderer';
import { TacticalMapView } from './TacticalMapView';
import type { TacticalSessionPort } from './TacticalSessionPort';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import { buildInspectorObjects, type TacticalObject } from './TacticalInspector';
import { compareSelection, reconcileSelection, selectionKey, type TacticalIdentity } from './TacticalSelection';
import type { TacticalActivityMarker } from './TacticalActivityLayer';
import { TacticalActivityAccumulator } from './TacticalActivityAccumulator';
import type { DynamicWorldSnapshot } from './TacticalDynamicWorldSync';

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
  readHudSettings?(): HudMinimapSettings;
  updateHudSettings?(patch: Partial<HudMinimapSettings>): void;
  readHeading?(): number;
  route?: TacticalRouteNavigation;
  position?(): Position;
  updateRouteHud?(text: string, status: string): void;
}

const MIN_ELEVATION = (26 * Math.PI) / 180;
const MAX_ELEVATION = (80 * Math.PI) / 180;

export class TacticalMapController {
  private readonly view: TacticalMapView;
  private readonly map?: TacticalMapRenderer;
  private readonly accumulator?: TacticalActivityAccumulator;
  private readonly briefing = {
    x: 0,
    z: 0,
    size: 540,
    azimuth: DEFAULT_AZIMUTH_RAD,
    elevation: DEFAULT_ELEVATION_RAD,
  };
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
  private worldRevision?: string;
  private readonly bounds?: { minX: number; minZ: number; maxX: number; maxZ: number };

  constructor(private readonly options: TacticalOptions) {
    const { root, renderer, atlas, roadTargets } = options;
    if (atlas?.terrain) {
      const { origin: [minX, minZ], step, columns, rows } = atlas.terrain;
      const maxX = minX + (columns - 1) * step, maxZ = minZ + (rows - 1) * step;
      this.bounds = { minX, minZ, maxX, maxZ };
      this.centre.x = this.briefing.x = this.compact.x = (minX + maxX) / 2;
      this.centre.z = this.briefing.z = this.compact.z = (minZ + maxZ) / 2;
      this.worldRevision = atlas.dynamicWorld?.revision;
      this.map = new TacticalMapRenderer(renderer, { ...atlas, terrain: atlas.terrain }, roadTargets);
      this.accumulator = new TacticalActivityAccumulator({ minX, minZ, maxX, maxZ, cellSize: 12 });
    }
    this.view = new TacticalMapView(root, renderer.domElement, {
      canOpen: options.canOpen,
      capture: options.capture,
      pan: (x, y) => this.pan(x, y),
      orbit: (dAz, dEl) => this.orbit(dAz, dEl),
      resetView: () => this.resetView(),
      zoom: (factor, x, y) => this.zoom(factor, x, y),
      pick: (x, y) => this.pick(x, y),
      routeAt: (x, y) => this.pick(x, y, true),
      clearRoute: () => options.route?.state.clear(),
      toggleLayer: (layer, visible) => {
        this.map?.setLayer(layer, visible);
        this.rebuildInspector();
      },
      applyPreset: preset => {
        const state = this.map?.applyPreset(preset) ?? {
          sectors: true, buildings: true, editorObjects: true, rooms: true,
          heatmap: false, players: true, npcs: true, minigames: true, events: true,
        };
        this.rebuildInspector();
        return state;
      },
      inspect: key => this.select(this.objects.get(key)),
      routeSelection: () => this.routeSelection(),
      routeCentre: (x, y) => this.pick(x, y, true),
      readHudSettings: () => this.currentHudSettings(),
      toggleHudEnabled: () => {
        const current = this.currentHudSettings();
        this.options.updateHudSettings?.({ enabled: !current.enabled });
      },
      cycleHudDisplayMode: () => {
        const current = this.currentHudSettings();
        const order: HudMinimapSettings['displayMode'][] = ['minimal', 'navigation', 'full'];
        const next = order[(order.indexOf(current.displayMode) + 1) % order.length];
        this.options.updateHudSettings?.({ displayMode: next });
      },
      adjustHudZoom: delta => {
        const current = this.currentHudSettings();
        const next = Math.max(60, Math.min(240, current.zoomLevel + delta));
        this.options.updateHudSettings?.({ zoomLevel: next });
      },
    });
    this.view.applyHudSettings(this.currentHudSettings());
    this.view.setCompass(this.briefing.azimuth);
    if (!this.map) this.view.setUnavailable();
  }

  get isOpen(): boolean { return this.view.isOpen; }
  open(): boolean { return this.view.openFromMenu(); }
  close(): void { this.view.close(); }
  readRenderMetrics() { return this.map?.readRenderMetrics(); }
  readRoute() { return this.options.route?.state.read(); }
  readNpcMarkers(): readonly TacticalNpcMarker[] { return this.map?.readNpcMarkers() ?? []; }
  readWorldRevision(): string | undefined { return this.worldRevision; }

  /** Incrementally syncs dynamic World-Editor objects & room overlays without tearing down WebGL state. */
  syncDynamicWorld(snapshot: DynamicWorldSnapshot): void {
    if (!this.map || snapshot.revision === this.worldRevision) return;
    this.worldRevision = snapshot.revision;
    if (this.options.atlas) {
      this.options.atlas.dynamicWorld = snapshot;
    }
    this.map.updateDynamicOverlays(snapshot.editorObjects, snapshot.rooms);
    this.rebuildInspector();
  }

  render(now: number): void {
    const hudSettings = this.currentHudSettings();
    this.view.applyHudSettings(hudSettings);
    const briefing = this.view.isOpen;
    const reduced = this.options.reducedMotion() || !!this.motionPreference?.matches;
    this.view.setReducedMotion(reduced);
    const map = this.map;
    if (!map) return;
    map.setContextLost(this.view.graphicsLost);
    if (this.view.graphicsLost) return;

    // When briefing is closed and the opt-in HUD minimap is OFF, skip all map rendering completely (0 draw calls).
    const shouldRender = briefing || hudSettings.enabled;
    const sample = briefing !== this.lastBriefing || now - this.sampledAt >= 100;
    if (sample) {
      const { players, generation, scope, status } = this.options.session.read();
      const route = this.options.route;
      const position = this.options.position?.();
      if (route && position) {
        route.state.update(
          scope && {
            room: scope.roomId,
            generation,
            profile: scope.profileRevisionId,
            geometry: route.geometry,
            ready: status === 'ready',
            streamingRevision: route.readyRevision(),
          },
          position,
          now,
          route.recheck,
        );
        const snapshot = route.state.read();
        const text = routeLabel(snapshot);
        this.view.setRoute(text, snapshot.status);
        this.options.updateRouteHud?.(text, snapshot.status);
        map.updateRoute(snapshot);
      }

      if (!shouldRender) {
        this.lastBriefing = briefing;
        this.sampledAt = now;
        return;
      }

      const local = players.find(pin => pin.local);
      this.compact.x = local?.x ?? this.centre.x;
      this.compact.z = local?.z ?? this.centre.z;
      this.compact.size = hudSettings.zoomLevel;
      this.players = players;
      this.activities = this.options.readActivities();
      map.updatePlayers(this.players, generation);
      map.updateActivities(this.activities);
      if (this.accumulator) {
        this.accumulator.ingest(
          scope ? { roomId: scope.roomId, profileRevisionId: scope.profileRevisionId, generation } : undefined,
          this.activities,
          now,
          {
            reducedMotion: reduced,
            visibleEvents: map.layers.isVisible('events'),
            visibleMinigames: map.layers.isVisible('minigames'),
          },
        );
        map.updateHeatmap(this.accumulator.readHeatmap());
        map.updatePulses(this.accumulator.readPulses(now, reduced));
      }
      if (generation !== this.generation) this.selected = undefined;
      this.generation = generation;
      this.lastBriefing = briefing;
      this.sampledAt = now;
    }

    if (!shouldRender) return;

    if (briefing || sample) {
      const npcs = this.options.readNpcs();
      map.updateNpcs(npcs, briefing);
      if (sample) this.rebuildInspector();
    }

    const rect = this.view.surface.getBoundingClientRect();
    const compactAzimuth = hudSettings.orientation === 'heading-up'
      ? -(this.options.readHeading?.() ?? 0)
      : 0;
    const focus = briefing
      ? { ...this.briefing, size: this.briefingHeight(rect) }
      : {
          ...this.compact,
          azimuth: compactAzimuth,
          elevation: hudSettings.displayMode === 'minimal' ? (76 * Math.PI) / 180 : (58 * Math.PI) / 180,
          compactAlpha: hudSettings.opacity / 100,
          minimal: hudSettings.displayMode === 'minimal',
        };
    this.view.setCompass(this.briefing.azimuth);
    map.render(now, rect, focus, briefing, reduced);
  }

  dispose(): void {
    try { this.view.dispose(); }
    finally { this.map?.dispose(); }
  }

  private currentHudSettings(): HudMinimapSettings {
    return this.options.readHudSettings?.() ?? DEFAULT_HUD_MINIMAP_SETTINGS;
  }

  private pan(dx: number, dy: number): void {
    const bounds = this.bounds;
    if (!this.map || !bounds) return;
    const rect = this.view.surface.getBoundingClientRect();
    const { x, z } = this.map.groundOffset(dx, dy, Math.max(rect.height, 1), this.briefingHeight(rect));
    this.briefing.x = Math.min(bounds.maxX, Math.max(bounds.minX, this.briefing.x + x));
    this.briefing.z = Math.min(bounds.maxZ, Math.max(bounds.minZ, this.briefing.z + z));
  }

  private orbit(deltaAzimuth: number, deltaElevation: number): void {
    this.briefing.azimuth = (this.briefing.azimuth + deltaAzimuth) % (Math.PI * 2);
    this.briefing.elevation = Math.max(
      MIN_ELEVATION,
      Math.min(MAX_ELEVATION, this.briefing.elevation + deltaElevation),
    );
    this.view.setCompass(this.briefing.azimuth);
  }

  private resetView(): void {
    this.briefing.azimuth = DEFAULT_AZIMUTH_RAD;
    this.briefing.elevation = DEFAULT_ELEVATION_RAD;
    this.briefing.x = this.centre.x;
    this.briefing.z = this.centre.z;
    this.briefing.size = 540;
    this.view.setCompass(this.briefing.azimuth);
  }

  private briefingHeight(rect: DOMRect): number {
    return this.briefing.size * Math.max(1, 0.83 * rect.height / Math.max(1, rect.width));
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
    if (this.selected?.kind === 'building') {
      const target = this.objects.get(selectionKey(this.selected))?.route;
      if (target) {
        state.select({ kind: 'building', ...target }, position, performance.now());
        return;
      }
    }
    const point = this.map?.pickTerrain(u, v);
    state.select(
      point
        ? { kind: 'terrain', point: { x: point.x, y: point.y, z: point.z }, label: 'Geländeziel' }
        : { kind: 'unavailable', label: 'Geländeziel' },
      position,
      performance.now(),
    );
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
    this.objects = buildInspectorObjects(
      atlas,
      this.map.proxyIds,
      this.players,
      this.map.readNpcMarkers(),
      this.activities,
      this.map.layers.visible('event'),
    );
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
