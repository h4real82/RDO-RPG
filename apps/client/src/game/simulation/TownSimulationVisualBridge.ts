import { Group, Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BuildingSystemState } from '@rdo-rpg/shared';
import { groundAndScaleModel } from '../world/GroundedModel';
import { disposeObjectResources } from '../world/ResourceDisposer';
import { TownSimulationManager } from './TownSimulationManager';

export interface GroundHeightProvider {
  heightAt: (x: number, z: number, searchFrom?: number) => number | undefined;
}

export interface TownSimulationVisualBridgeOptions {
  scene: Scene;
  ground: GroundHeightProvider;
  signal?: AbortSignal;
  simManager?: TownSimulationManager;
}

interface Waypoint {
  x: number;
  z: number;
}

// Authored gameplay placements in Valentine world coordinates, beside the
// registered buildings and terrain roads.
const OFFICER_PATROLS = [
  { id: 'officer-malloy-sr', url: '/runtime/NPC/police_deputy_01.glb', speed: 1.1,
    waypoints: [{ x: -277, z: -794.5 }, { x: -280, z: -794.1 }, { x: -285, z: -793.5 }] },
  { id: 'officer-miller', url: '/runtime/NPC/police_deputy_02.glb', speed: 1.0,
    waypoints: [{ x: -196, z: -646 }, { x: -192.5, z: -642 }, { x: -190, z: -639 }] },
  { id: 'officer-cooper', url: '/runtime/NPC/police_deputy_03.glb', speed: 1.15,
    waypoints: [{ x: -303, z: -792.8 }, { x: -299, z: -793.4 }, { x: -294, z: -794 }] },
  { id: 'officer-barnes', url: '/runtime/NPC/police_deputy_04.glb', speed: 1.05,
    waypoints: [{ x: -318, z: -790.9 }, { x: -314, z: -791.5 }, { x: -310, z: -792 }] },
];

const WORKER_BASE = { x: -336, z: -794 };
const REPAIR_SITES: Readonly<Record<string, Waypoint>> = {
  'smithfields-saloon': { x: -302.5, z: -795.3 },
  'general-store': { x: -319.6, z: -790.5 },
  station: { x: -188, z: -647 },
};

const WORKERS = [
  { role: 'carpenter', url: '/runtime/NPC/worker_carpenter.glb', offset: { x: 0, z: 0 } },
  { role: 'foreman', url: '/runtime/NPC/worker_foreman.glb', offset: { x: -1.2, z: -0.5 } },
  { role: 'helper', url: '/runtime/NPC/worker_helper.glb', offset: { x: 1.1, z: 0.6 } },
];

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
  { url: '/runtime/interiors/props/prop_cargo_crate_wood.glb', height: 0.85, pos: { x: -184, z: -646.8 } },
  { url: '/runtime/interiors/props/prop_cargo_barrel_whiskey.glb', height: 0.95, pos: { x: -304.6, z: -796 } },
  { url: '/runtime/interiors/props/prop_cargo_sack_flour.glb', height: 0.55, pos: { x: -183, z: -646.3 } },
  { url: '/runtime/interiors/props/prop_cargo_parcel_medicine.glb', height: 0.45, pos: { x: -281.6, z: -800 } },
  { url: '/runtime/interiors/props/prop_cargo_crate_contraband.glb', height: 0.80, pos: { x: -227, z: -748.5 } },
];

interface OfficerActor {
  id: string;
  url: string;
  waypoints: Waypoint[];
  speed: number;
  mesh?: Group;
  currentWaypointIndex: number;
  progress: number;
}

export class TownSimulationVisualBridge {
  private readonly scene: Scene;
  private readonly ground: GroundHeightProvider;
  private readonly signal?: AbortSignal;
  private readonly simManager: TownSimulationManager;
  private readonly rootGroup = new Group();
  private readonly loader = new GLTFLoader();
  private readonly officerActors: OfficerActor[] = OFFICER_PATROLS.map(patrol => ({
    ...patrol, currentWaypointIndex: 0, progress: 0,
  }));
  private readonly workerMeshes: Array<Group | undefined> = [];
  private readonly pendingGround = new Map<Group, Waypoint>();
  private wagonMesh?: Group;
  private disposed = false;

  constructor(options: TownSimulationVisualBridgeOptions) {
    this.scene = options.scene;
    this.ground = options.ground;
    this.signal = options.signal;
    this.simManager = options.simManager ?? TownSimulationManager.getInstance();

    this.rootGroup.name = 'town-simulation-visual-bridge';
    this.rootGroup.userData.provenance = 'authored-gameplay';
    this.scene.add(this.rootGroup);
    if (typeof window !== 'undefined') this.initActors();
  }

  private initActors(): void {
    for (const actor of this.officerActors) {
      this.loadModel(actor.url, `visual-actor-${actor.id}`, 1.82, mesh => {
        actor.mesh = mesh;
        this.updateOfficer(actor, 0);
      });
    }

    WORKERS.forEach((worker, index) => {
      this.loadModel(worker.url, `visual-worker-${worker.role}`, 1.80, mesh => {
        this.workerMeshes[index] = mesh;
        this.updateWorker(mesh, worker.offset, this.repairSite(this.simManager.getState().buildings));
      });
    });

    this.loadModel('/runtime/vehicles/vehicle_delivery_wagon_1899.glb', 'visual-vehicle-delivery-wagon', 2.35, mesh => {
      this.wagonMesh = mesh;
      this.updateWagon(mesh);
    });

    this.loadModel('/runtime/NPC/undertaker_silas.glb', 'visual-actor-undertaker-silas', 1.84, mesh => {
      this.placeStaticModel(mesh, { x: -240.3, z: -807.5 });
    });

    CARGO_PROPS.forEach((prop, index) => {
      this.loadModel(prop.url, `visual-prop-cargo-${index}`, prop.height, mesh => {
        this.placeStaticModel(mesh, prop.pos);
      }, false);
    });
  }

  private loadModel(url: string, name: string, height: number, place: (mesh: Group) => void, isActor = true): void {
    this.loader.load(url, gltf => {
      if (this.disposed || this.signal?.aborted) {
        disposeObjectResources(gltf.scene);
        return;
      }
      const mesh = groundAndScaleModel(gltf.scene, height);
      mesh.name = name;
      if (isActor) mesh.userData.isSimActor = true;
      place(mesh);
      this.rootGroup.add(mesh);
    }, undefined, error => {
      if (!this.disposed && !this.signal?.aborted) {
        console.warn(`[TownSimulationVisualBridge] Could not load ${url}:`, error);
      }
    });
  }

  private placeOnGround(mesh: Group, x: number, z: number): void {
    const y = this.ground.heightAt(x, z);
    mesh.visible = y !== undefined;
    mesh.position.set(x, y ?? mesh.position.y, z);
  }

  private placeStaticModel(mesh: Group, position: Waypoint): void {
    this.placeOnGround(mesh, position.x, position.z);
    // A model can load before its terrain chunk. Retry when the world streams it in.
    if (mesh.visible) this.pendingGround.delete(mesh);
    else this.pendingGround.set(mesh, position);
  }

  private updateOfficer(actor: OfficerActor, deltaSeconds: number): void {
    if (!actor.mesh) return;
    const officer = this.simManager.getState().police.officers.find(entry => entry.id === actor.id);
    if (officer?.status !== 'active') {
      actor.mesh.visible = false;
      return;
    }

    const current = actor.waypoints[actor.currentWaypointIndex];
    const nextIndex = (actor.currentWaypointIndex + 1) % actor.waypoints.length;
    const next = actor.waypoints[nextIndex];
    const dx = next.x - current.x;
    const dz = next.z - current.z;
    actor.progress = Math.min(1, actor.progress + actor.speed * deltaSeconds / Math.hypot(dx, dz));
    this.placeOnGround(actor.mesh, current.x + dx * actor.progress, current.z + dz * actor.progress);
    actor.mesh.rotation.y = Math.atan2(dx, dz);
    if (actor.progress === 1) {
      actor.currentWaypointIndex = nextIndex;
      actor.progress = 0;
    }
  }

  private repairSite(buildings: BuildingSystemState): Waypoint {
    const team = buildings.repairTeam;
    if (team.status !== 'repairing') return WORKER_BASE;
    const ticket = buildings.repairQueue.find(entry => entry.ticketId === team.activeTicketId);
    return (ticket && REPAIR_SITES[ticket.buildingId]) ?? WORKER_BASE;
  }

  private updateWorker(mesh: Group, offset: Waypoint, site: Waypoint): void {
    this.placeOnGround(mesh, site.x + offset.x, site.z + offset.z);
  }

  private updateWagon(mesh: Group): void {
    const wagon = this.simManager.getState().trade.deliveryWagon;
    if (wagon.status !== 'en_route') {
      this.placeOnGround(mesh, DELIVERY_BAY.x, DELIVERY_BAY.z);
      mesh.rotation.y = -Math.PI / 2;
      return;
    }

    const segment = (1 - Math.min(1, Math.max(0, wagon.nextDeliverySeconds / 180))) * (DELIVERY_ROUTE.length - 1);
    const index = Math.min(Math.floor(segment), DELIVERY_ROUTE.length - 2);
    const progress = segment - index;
    const start = DELIVERY_ROUTE[index];
    const end = DELIVERY_ROUTE[index + 1];
    this.placeOnGround(mesh, start.x + (end.x - start.x) * progress, start.z + (end.z - start.z) * progress);
    mesh.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
  }

  public update(deltaSeconds: number): void {
    if (this.disposed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;

    for (const [mesh, position] of this.pendingGround) this.placeStaticModel(mesh, position);
    for (const actor of this.officerActors) this.updateOfficer(actor, deltaSeconds);
    const repairSite = this.repairSite(this.simManager.getState().buildings);
    this.workerMeshes.forEach((mesh, index) => {
      if (mesh) this.updateWorker(mesh, WORKERS[index].offset, repairSite);
    });
    if (this.wagonMesh) this.updateWagon(this.wagonMesh);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    disposeObjectResources(this.rootGroup);
    this.scene.remove(this.rootGroup);
    this.pendingGround.clear();
  }
}
