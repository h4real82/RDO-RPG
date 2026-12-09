import { Group, Quaternion, Scene, Vector3, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DELIVERY_WAGON_ID, TOWN_SCENE_MODELS, type TownSceneChanges } from '@rdo-rpg/world-contracts';
import { DEFAULT_TOWN_SIMULATION_STATE, OFFICER_PATROLS, TACTICAL_NPC_PATROLS, type BuildingSystemState } from '@rdo-rpg/shared';
import { groundAndScaleModel } from '../world/GroundedModel';
import { disposeObjectResources } from '../world/ResourceDisposer';
import { TownSimulationManager } from './TownSimulationManager';
import { updatePatrolProgress, type PatrolProgress, type Waypoint } from './SceneMotion';
import { applyScenePreset, loadVerifiedModel, SceneActorMotion } from './SceneAssetAppearance';
import type { TacticalNpcMarker, TacticalNpcSample } from '../tactical/TacticalNpcLayer';

export interface GroundHeightProvider {
  heightAt: (x: number, z: number, searchFrom?: number) => number | undefined;
}

export interface TownSimulationVisualBridgeOptions {
  scene: Scene;
  ground: GroundHeightProvider;
  signal?: AbortSignal;
  simManager?: TownSimulationManager;
  changes?: TownSceneChanges;
  onDiagnostics?: (messages: string[]) => void;
  canMove?: (from: Vector3, to: Vector3) => boolean;
  isRegionReady?: (x: number, z: number) => boolean;
  tacticalPatrols?: boolean;
}

const WORKER_BASE = { x: -336, z: -794 };
const REPAIR_SITES: Readonly<Record<string, Waypoint>> = {
  'smithfields-saloon': { x: -302.5, z: -795.3 },
  'general-store': { x: -319.6, z: -790.5 },
  station: { x: -188, z: -647 },
};

const WORKERS = [
  { id: 'worker-carpenter', offset: { x: 0, z: 0 } },
  { id: 'worker-foreman', offset: { x: -1.2, z: -0.5 } },
  { id: 'worker-helper', offset: { x: 1.1, z: 0.6 } },
];
const WORKER_IDLE_SECONDS = 12;

const DELIVERY_BAY = { x: -317, z: -785.5 };
const DELIVERY_ROUTE = [
  { x: -198.4, z: -665.4 },
  { x: -225.1, z: -708.7 },
  { x: -247.7, z: -747.9 },
  { x: -259.3, z: -793.7 },
  { x: -270.9, z: -794.7 },
  { x: -289.5, z: -791.2 },
  { x: -310.1, z: -788.7 },
  DELIVERY_BAY,
];

const CARGO_PROPS = [
  { id: 'prop-cargo-crate-wood', height: 0.85, pos: { x: -184, z: -646.8 } },
  { id: 'prop-cargo-barrel-whiskey', height: 0.95, pos: { x: -304.6, z: -796 } },
  { id: 'prop-cargo-sack-flour', height: 0.55, pos: { x: -183, z: -646.3 } },
  { id: 'prop-cargo-parcel-medicine', height: 0.45, pos: { x: -281.6, z: -800 } },
  { id: 'prop-cargo-crate-contraband', height: 0.80, pos: { x: -227, z: -748.5 } },
];

interface LoadedModel { root: Group; motion?: SceneActorMotion }
type ActorPosition = Readonly<{ x: number; y: number; z: number }>;

interface TownActorConversation {
  actor: Group;
  name: string;
  line: string;
}

function sourceNode(root: Group, name: string): Object3D | undefined {
  let match: Object3D | undefined;
  root.traverse(node => {
    if (!match && (node.userData.name ?? node.name) === name) match = node;
  });
  return match;
}
interface OfficerActor {
  id: string;
  waypoints: readonly Waypoint[];
  speed: number;
  model?: LoadedModel;
  patrol: PatrolProgress;
  tactical: boolean;
  routeClear?: boolean;
}

interface Wheel {
  node: Object3D;
  axis: Vector3;
  radius: number;
  rest: Quaternion;
}

export class TownSimulationVisualBridge {
  private readonly rootGroup = new Group();
  private readonly loader = new GLTFLoader();
  private readonly lifetime = new AbortController();
  private readonly simManager: TownSimulationManager;
  private readonly motions: SceneActorMotion[] = [];
  private readonly diagnostics = new Set<string>();
  private readonly officerActors: OfficerActor[] = OFFICER_PATROLS.map(patrol => ({
    id: patrol.npcId, waypoints: patrol.waypoints, speed: patrol.speed,
    tactical: !!this.options.tacticalPatrols && TACTICAL_NPC_PATROLS.includes(patrol) && !this.options.changes?.models?.[patrol.npcId],
    patrol: { segment: 0, distance: 0, idleSeconds: 0 },
  }));
  private readonly tacticalMarkers: TacticalNpcMarker[] = [];
  private readonly workerModels: Array<LoadedModel | undefined> = [];
  private workerIdleTime = 0;
  private readonly pendingGround = new Map<Group, Waypoint>();
  private readonly workerStep = new Vector3();
  private readonly workerCurrent = new Vector3();
  private readonly patrolStep = new Vector3();
  private readonly nextPatrol: PatrolProgress = { segment: 0, distance: 0, idleSeconds: 0 };
  private readonly wheelTurn = new Quaternion();
  private wagonMesh?: Group;
  private wheels: Wheel[] = [];
  private teamMotions: SceneActorMotion[] = [];
  private wagonTravel = 0;
  private wagonMoving = false;
  private readonly onAbort = (event: Event): void => {
    try {
      if (event && !this.lifetime.signal.aborted) this.lifetime.abort();
    } catch (error) {
      console.error('Could not cancel Valentine scene assets.', error);
    }
  };

  constructor(private readonly options: TownSimulationVisualBridgeOptions) {
    this.simManager = options.simManager ?? TownSimulationManager.getInstance();
    this.rootGroup.name = 'town-simulation-visual-bridge';
    this.rootGroup.userData.provenance = 'authored-gameplay';
    this.options.scene.add(this.rootGroup);
    options.signal?.addEventListener('abort', this.onAbort, { once: true });
    if (options.signal?.aborted) this.lifetime.abort();
    else if (typeof window !== 'undefined') this.initActors();
  }

  private report(id: string, error: unknown): void {
    if (this.lifetime.signal.aborted) return;
    const message = `${id}: ${error instanceof Error ? error.message : String(error)}`;
    if (this.diagnostics.has(message)) return;
    this.diagnostics.add(message);
    this.options.onDiagnostics?.([...this.diagnostics]);
    console.warn(message);
  }

  private initActors(): void {
    for (const actor of this.officerActors) {
      this.loadModel(actor.id, 1.82, model => {
        actor.model = model;
        model.root.userData.sceneInspection.route = actor.waypoints;
        if (actor.tactical) this.applyTacticalNpc(actor);
        else this.updateOfficer(actor, 0);
      });
    }
    WORKERS.forEach((worker, index) => {
      this.loadModel(worker.id, 1.80, model => {
        this.workerModels[index] = model;
        this.updateWorker(model, worker.offset, WORKER_BASE, 0);
      });
    });
    this.loadModel(DELIVERY_WAGON_ID, 2.35, model => {
      this.wagonMesh = model.root;
      model.root.userData.sceneInspection.route = DELIVERY_ROUTE;
      this.updateWagon(model.root);
      if (this.options.changes?.wagon) void this.attachWagonTeam(model.root);
    });
    this.loadModel('undertaker-silas', 1.84, model => this.placeStaticModel(model.root, { x: -240.3, z: -807.5 }));
    for (const prop of CARGO_PROPS) {
      this.loadModel(prop.id, prop.height, model => this.placeStaticModel(model.root, prop.pos), false);
    }
  }

  private loadModel(id: string, height: number, place: (model: LoadedModel) => void, isActor = true): void {
    const binding = this.options.changes?.models?.[id];
    const preset = binding?.materialPresetId && this.options.changes?.presets?.[binding.materialPresetId];
    const install = (gltf: GLTF, url: string, motion?: SceneActorMotion) => {
      if (this.lifetime.signal.aborted) {
        motion?.dispose();
        disposeObjectResources(gltf.scene);
        return;
      }
      if (motion) this.motions.push(motion);
      const root = groundAndScaleModel(gltf.scene, height);
      root.name = `visual-${id}`;
      if (isActor) root.userData.isSimActor = true;
      root.userData.sceneInspection = {
        id, name: id, assetUrl: url, clips: (gltf.animations ?? []).map(clip => clip.name),
        provenance: 'authored-gameplay',
      };
      place({ root, motion });
      this.rootGroup.add(root);
    };
    const loadBase = () => this.loader.load(TOWN_SCENE_MODELS[id], gltf => {
      if (!preset || this.lifetime.signal.aborted) {
        install(gltf, TOWN_SCENE_MODELS[id]);
        return;
      }
      void applyScenePreset(gltf.scene, preset, binding.materialPresetId!, this.lifetime.signal)
        .catch(error => this.report(id, error))
        .then(() => install(gltf, TOWN_SCENE_MODELS[id]));
    }, undefined, error => this.report(id, error));

    if (!binding?.asset) {
      loadBase();
      return;
    }
    const asset = binding.asset;
    void loadVerifiedModel(this.loader, asset, this.lifetime.signal).then(async gltf => {
      try {
        if (preset) await applyScenePreset(gltf.scene, preset, binding.materialPresetId!, this.lifetime.signal);
        install(gltf, asset.url, binding.clips ? new SceneActorMotion(gltf, binding.clips) : undefined);
      } catch (error) {
        disposeObjectResources(gltf.scene);
        throw error;
      }
    }).catch(error => {
      this.report(id, error);
      if (!this.lifetime.signal.aborted) loadBase();
    });
  }

  private async attachWagonTeam(root: Group): Promise<void> {
    const wagon = this.options.changes?.wagon;
    if (!wagon || root.userData.sceneInspection.assetUrl !== this.options.changes?.models?.[DELIVERY_WAGON_ID]?.asset?.url) return;
    const signal = this.lifetime.signal;
    const loaded: Array<{ anchor: Object3D; wrapper: Group; model: GLTF; motion?: SceneActorMotion }> = [];
    try {
      // Load into a temporary collection before attaching any part of the team.
      const wheels = wagon.wheels.map(({ node, radius, axis }) => {
        const wheel = sourceNode(root, node);
        if (!wheel) throw new Error(`Radknoten fehlt: ${node}`);
        const direction = new Vector3();
        direction[axis] = 1;
        return { node: wheel, radius, axis: direction, rest: wheel.quaternion.clone() };
      });
      for (const component of wagon.components) {
        const anchor = sourceNode(root, component.anchor);
        if (!anchor) throw new Error(`Gespann-Anker fehlt: ${component.anchor}`);
        const model = await loadVerifiedModel(this.loader, component.asset, signal);
        const wrapper = new Group();
        const part: typeof loaded[number] = { anchor, wrapper, model };
        loaded.push(part);
        signal.throwIfAborted();
        part.motion = new SceneActorMotion(model, component.clips);
        wrapper.position.copy(component.offset);
        wrapper.rotation.y = component.yaw;
        wrapper.userData.sceneInspection = {
          id: `${DELIVERY_WAGON_ID}/${component.anchor}`, name: component.role, assetUrl: component.asset.url,
          clips: model.animations.map(clip => clip.name), provenance: 'authored-gameplay',
          attachments: [{ anchor: component.anchor, role: component.role, offset: component.offset }],
        };
        wrapper.add(model.scene);
      }
      for (const { anchor, wrapper } of loaded) anchor.add(wrapper);
      root.userData.sceneInspection.attachments = wagon.components.map(({ anchor, role, offset }) => ({ anchor, role, offset }));
      root.userData.sceneInspection.wheels = wagon.wheels;
      this.wheels = wheels;
      this.teamMotions = loaded.flatMap(part => part.motion ? [part.motion] : []);
      this.motions.push(...this.teamMotions);
      this.simManager.setWagonDrivable(true);
    } catch (error) {
      for (const part of loaded) {
        part.motion?.dispose();
        disposeObjectResources(part.model.scene);
      }
      this.report(DELIVERY_WAGON_ID, error);
    }
  }

  private placeOnGround(mesh: Group, x: number, z: number): void {
    const y = this.options.ground.heightAt(x, z);
    mesh.visible = y !== undefined;
    mesh.position.set(x, y ?? mesh.position.y, z);
  }

  private placeStaticModel(mesh: Group, position: Waypoint): void {
    this.placeOnGround(mesh, position.x, position.z);
    // The model can load before its terrain chunk.
    if (mesh.visible) this.pendingGround.delete(mesh);
    else this.pendingGround.set(mesh, position);
  }

  private updateOfficer(actor: OfficerActor, delta: number): void {
    const { model, patrol, waypoints } = actor;
    if (!model) return;
    const officer = this.simManager.getState().police.officers.find(entry => entry.id === actor.id);
    const data = model.root.userData.sceneInspection;
    data.state = officer?.status;
    if (officer?.status !== 'active') {
      model.root.visible = false;
      return;
    }
    const root = model.root;
    const currentY = this.options.ground.heightAt(root.position.x, root.position.z);
    if (!delta || currentY === undefined || !root.visible) {
      const current = updatePatrolProgress(waypoints, { ...patrol }, 0, 5, 0);
      this.placeOnGround(root, current.x, current.z);
      return;
    }
    root.position.y = currentY;
    const next = Object.assign(this.nextPatrol, patrol);
    next.direction = patrol.direction;
    const repeat = this.options.changes?.models?.[actor.id]?.repeatAfterSeconds ?? 5;
    const position = updatePatrolProgress(waypoints, next, actor.speed * delta, repeat, delta);
    const y = this.options.ground.heightAt(position.x, position.z);
    const changed = position.x !== root.position.x || position.z !== root.position.z;
    if (y === undefined || changed && this.options.canMove?.(root.position, this.patrolStep.set(position.x, y, position.z)) === false) {
      data.state = 'blocked';
      model.motion?.play('idle');
      // Retreat to the last waypoint if a loaded obstruction cuts the current leg short.
      if (y !== undefined && patrol.distance > 0) {
        const direction = patrol.direction ?? 1;
        const from = waypoints[patrol.segment];
        patrol.segment += direction;
        const to = waypoints[patrol.segment];
        patrol.distance = Math.hypot(to.x - from.x, to.z - from.z) - patrol.distance;
        patrol.direction = direction === 1 ? -1 : 1;
      }
      return;
    }

    Object.assign(patrol, next);
    root.position.set(position.x, y, position.z);
    if (position.heading !== undefined) root.rotation.y = position.heading;
    data.state = position.moving ? 'walk' : 'idle';
    model.motion?.play(position.moving ? 'walk' : 'idle');
  }

  isLocalPatrolActive(id: string): boolean {
    return this.simManager.getState().police.officers.some(officer => officer.id === id && officer.status === 'active');
  }

  readTacticalNpcs(): readonly TacticalNpcMarker[] {
    return this.tacticalMarkers;
  }

  inspectTacticalNpcs() {
    return this.officerActors.flatMap(({ id, model, tactical, routeClear }) => tactical && model ? [{
      id, routeClear, visible: model.root.visible, action: model.root.userData.sceneInspection?.state,
      pose: { x: model.root.position.x, y: model.root.position.y, z: model.root.position.z, heading: model.root.rotation.y },
    }] : []);
  }

  private validateTacticalRoute(waypoints: readonly Waypoint[]): boolean | undefined {
    let previous: Vector3 | undefined;
    for (let i = 1; i < waypoints.length; i++) {
      const { x, z } = waypoints[i - 1];
      const dx = waypoints[i].x - x, dz = waypoints[i].z - z;
      const count = Math.ceil(Math.hypot(dx, dz) / .5);
      for (let step = i === 1 ? 0 : 1; step <= count; step++) {
        const px = x + dx * step / count, pz = z + dz * step / count;
        if (this.options.isRegionReady?.(px, pz) === false) return undefined;
        const y = this.options.ground.heightAt(px, pz);
        if (y === undefined) return undefined;
        const point = new Vector3(px, y, pz);
        if (previous && (this.options.canMove?.(previous, point) === false
          || this.options.canMove?.(point, previous) === false)) return false;
        previous = point;
      }
    }
    return true;
  }

  private applyTacticalNpc(actor: OfficerActor, sample?: TacticalNpcSample): void {
    const model = actor.model;
    if (!model) return;
    const { root, motion } = model;
    const pose = sample?.track.pose;
    const y = pose && this.options.ground.heightAt(pose.x, pose.z);
    root.visible = y !== undefined;
    if (!sample || !pose || y === undefined) return;
    root.position.set(pose.x, y, pose.z);
    root.rotation.y = pose.heading;
    root.userData.sceneInspection.state = sample.track.action;
    motion?.play(sample.track.action === 'patrol' ? 'walk' : 'idle');
    this.tacticalMarkers.push({ ...sample, y });
  }

  public nearbyTownActor(
    position: ActorPosition,
    reachable: (from: ActorPosition, to: ActorPosition) => boolean,
  ): TownActorConversation | undefined {
    const state = this.simManager.getState();
    let nearest: TownActorConversation | undefined;
    let radius = 2.4;
    const consider = (actor: Group | undefined, name: string, line: string) => {
      if (!actor?.visible || Math.abs(actor.position.y - position.y) > .75) return;
      const distance = Math.hypot(actor.position.x - position.x, actor.position.z - position.z);
      if (distance > radius || !reachable(position, actor.position)) return;
      radius = distance;
      nearest = { actor, name, line };
    };
    for (const actor of this.officerActors) {
      const officer = state.police.officers.find(entry => entry.id === actor.id);
      if (officer && (officer.status === 'active' || this.tacticalMarkers.some(({ track }) => track.npcId === actor.id))) {
        consider(actor.model?.root, officer.name, 'Ich gehe meine Runde. Wenn du Hilfe brauchst, melde dich im Sheriffbüro.');
      }
    }
    const repairing = state.buildings.repairTeam.status === 'repairing';
    for (const [index, worker] of WORKERS.entries()) {
      const definition = state.buildings.repairTeam.workers[index];
      consider(this.workerModels[index]?.root, definition?.name ?? worker.id,
        repairing ? 'Wir kümmern uns gerade um einen Reparaturauftrag.' : 'Das Werkzeug ist bereit. Jetzt warten wir auf den nächsten Auftrag.');
    }
    return nearest;
  }

  private repairSite(buildings: BuildingSystemState): Waypoint | undefined {
    const team = buildings.repairTeam;
    if (team.status !== 'repairing') return undefined;
    const ticket = buildings.repairQueue.find(entry => entry.ticketId === team.activeTicketId);
    return ticket ? REPAIR_SITES[ticket.buildingId] : undefined;
  }

  private updateWorker(model: LoadedModel, offset: Waypoint, site: Waypoint | undefined, delta: number): boolean {
    const { root, motion } = model;
    const time = this.workerIdleTime;
    // At camp the crew checks its supplies between jobs. Keep the routes parallel.
    const campDistance = Math.max(0, Math.min(1.5, 1.5 - Math.abs(time - 3)));
    const target = site ?? { x: WORKER_BASE.x, z: WORKER_BASE.z + campDistance };
    const x = target.x + offset.x, z = target.z + offset.z;
    const data = root.userData.sceneInspection;
    const speed = this.options.changes?.models?.[data.id]?.walkMetersPerSecond ?? 1.15;
    // The static fallback keeps the existing repair-site placement. Rigged overrides travel to jobs.
    if ((!motion && (site || data.state === 'repairing')) || !delta || !root.visible) {
      this.placeOnGround(root, x, z);
      data.state = site ? 'repairing' : 'idle';
      return true;
    }
    const dx = x - root.position.x, dz = z - root.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance === 0) {
      this.placeOnGround(root, x, z);
      const state = site ? 'work' : 'idle';
      data.state = state;
      motion?.play(state);
      return true;
    }
    const t = Math.min(1, speed * delta / distance);
    const nextX = root.position.x + dx * t, nextZ = root.position.z + dz * t;
    const fromY = this.options.ground.heightAt(root.position.x, root.position.z);
    const nextY = this.options.ground.heightAt(nextX, nextZ);
    const canMove = fromY !== undefined && nextY !== undefined &&
      (this.options.canMove?.(this.workerCurrent.set(root.position.x, fromY, root.position.z),
        this.workerStep.set(nextX, nextY, nextZ)) ?? true);
    if (!canMove) {
      data.state = 'blocked';
      motion?.play('idle');
      if (fromY !== undefined && nextY !== undefined) this.report(data.id, new Error('Kollisionsfreier Reparaturweg fehlt'));
      return false;
    }
    this.placeOnGround(root, nextX, nextZ);
    root.rotation.y = Math.atan2(dx, dz);
    data.state = 'walk';
    data.route = [WORKER_BASE, target];
    motion?.play('walk');
    return t === 1;
  }

  private updateWagon(mesh: Group): void {
    const wagon = this.simManager.getState().trade.deliveryWagon;
    const moving = wagon.status === 'en_route';
    mesh.userData.sceneInspection.state = wagon.status;
    for (const motion of this.teamMotions) motion.play(moving ? 'walk' : 'idle');
    if (!moving) {
      this.placeOnGround(mesh, DELIVERY_BAY.x, DELIVERY_BAY.z);
      mesh.rotation.y = -Math.PI / 2;
      this.wagonMoving = false;
      return;
    }
    const duration = DEFAULT_TOWN_SIMULATION_STATE.trade.deliveryWagon.nextDeliverySeconds;
    const segment = (1 - Math.min(1, Math.max(0, wagon.nextDeliverySeconds / duration))) * (DELIVERY_ROUTE.length - 1);
    const index = Math.min(Math.floor(segment), DELIVERY_ROUTE.length - 2);
    const progress = segment - index;
    const start = DELIVERY_ROUTE[index], end = DELIVERY_ROUTE[index + 1];
    const x = start.x + (end.x - start.x) * progress, z = start.z + (end.z - start.z) * progress;
    this.wagonTravel = this.wagonMoving ? this.wagonTravel + Math.hypot(x - mesh.position.x, z - mesh.position.z) : 0;
    this.wagonMoving = true;
    this.placeOnGround(mesh, x, z);
    mesh.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
    for (const wheel of this.wheels) {
      wheel.node.quaternion.copy(wheel.rest).multiply(this.wheelTurn.setFromAxisAngle(wheel.axis, this.wagonTravel / wheel.radius));
    }
  }

  public update(deltaSeconds: number, tacticalNpcs: readonly TacticalNpcSample[] = []): void {
    if (this.lifetime.signal.aborted || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    for (const [mesh, position] of this.pendingGround) this.placeStaticModel(mesh, position);
    this.tacticalMarkers.length = 0;
    for (const actor of this.officerActors) {
      if (actor.tactical && actor.model) actor.routeClear ??= this.validateTacticalRoute(actor.waypoints);
      if (!actor.tactical || actor.routeClear === false) this.updateOfficer(actor, deltaSeconds);
      else this.applyTacticalNpc(actor, actor.routeClear ? tacticalNpcs.find(sample => sample.track.npcId === actor.id) : undefined);
    }
    const site = this.repairSite(this.simManager.getState().buildings);
    this.workerIdleTime = site ? 0 : (this.workerIdleTime + deltaSeconds) % WORKER_IDLE_SECONDS;
    let ready = true;
    this.workerModels.forEach((model, index) => {
      if (model) ready = this.updateWorker(model, WORKERS[index].offset, site, deltaSeconds) && ready;
    });
    this.simManager.setRepairWorkersReady(!site || ready);
    if (this.wagonMesh) this.updateWagon(this.wagonMesh);
    for (const motion of this.motions) motion.update(deltaSeconds);
  }

  public dispose(): void {
    this.options.signal?.removeEventListener('abort', this.onAbort);
    this.lifetime.abort();
    for (const motion of this.motions) motion.dispose();
    this.motions.length = 0;
    disposeObjectResources(this.rootGroup);
    this.rootGroup.removeFromParent();
    this.pendingGround.clear();
    this.tacticalMarkers.length = 0;
  }
}
