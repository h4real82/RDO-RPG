import {
  Group,
  Scene,
  Vector3
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { groundAndScaleModel } from '../world/GroundedModel';
import { disposeObjectResources } from '../world/ResourceDisposer';
import { TownSimulationManager } from './TownSimulationManager';
import type { TownSimulationState, PoliceOfficerState } from '@rdo-rpg/shared';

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

interface OfficerActor {
  id: string;
  mesh?: Group;
  waypoints: Waypoint[];
  currentWaypointIndex: number;
  progress: number;
  speed: number;
}

export class TownSimulationVisualBridge {
  private scene: Scene;
  private ground: GroundHeightProvider;
  private signal?: AbortSignal;
  private simManager: TownSimulationManager;
  private rootGroup = new Group();
  private disposed = false;

  private loader = new GLTFLoader();
  private officerActors: OfficerActor[] = [];
  private workerMeshes: Group[] = [];
  private wagonMesh?: Group;
  private undertakerMesh?: Group;
  private cargoPropsGroup = new Group();

  constructor(options: TownSimulationVisualBridgeOptions) {
    this.scene = options.scene;
    this.ground = options.ground;
    this.signal = options.signal;
    this.simManager = options.simManager ?? TownSimulationManager.getInstance();

    this.rootGroup.name = 'town-simulation-visual-bridge';
    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.cargoPropsGroup);

    this.initActors();
  }

  private initActors(): void {
    if (typeof window === 'undefined') return;

    // 1. Initialize Officer Actors with authored patrol waypoints
    this.officerActors = [
      {
        id: 'officer-malloy-sr',
        waypoints: [
          { x: -28.0, z: 12.0 },
          { x: -36.0, z: 15.0 },
          { x: -44.0, z: 18.0 },
          { x: -36.0, z: 15.0 }
        ],
        currentWaypointIndex: 0,
        progress: 0,
        speed: 1.1
      },
      {
        id: 'officer-miller',
        waypoints: [
          { x: -65.0, z: 45.0 },
          { x: -75.0, z: 48.0 },
          { x: -82.0, z: 52.0 },
          { x: -75.0, z: 48.0 }
        ],
        currentWaypointIndex: 0,
        progress: 0,
        speed: 1.0
      },
      {
        id: 'officer-cooper',
        waypoints: [
          { x: -10.0, z: -15.0 },
          { x: -5.0, z: -24.0 },
          { x: 4.0, z: -18.0 },
          { x: -4.0, z: -12.0 }
        ],
        currentWaypointIndex: 0,
        progress: 0,
        speed: 1.15
      },
      {
        id: 'officer-barnes',
        waypoints: [
          { x: 15.0, z: 30.0 },
          { x: 24.0, z: 35.0 },
          { x: 18.0, z: 44.0 },
          { x: 10.0, z: 38.0 }
        ],
        currentWaypointIndex: 0,
        progress: 0,
        speed: 1.05
      }
    ];

    // Load Officer Models
    const officerModels = [
      { id: 'officer-malloy-sr', url: '/runtime/NPC/police_deputy_01.glb' },
      { id: 'officer-miller', url: '/runtime/NPC/police_deputy_02.glb' },
      { id: 'officer-cooper', url: '/runtime/NPC/police_deputy_03.glb' },
      { id: 'officer-barnes', url: '/runtime/NPC/police_deputy_04.glb' }
    ];

    officerModels.forEach((entry, idx) => {
      this.loader.load(entry.url, (gltf) => {
        if (this.disposed || this.signal?.aborted) {
          disposeObjectResources(gltf.scene);
          return;
        }
        const grounded = groundAndScaleModel(gltf.scene, 1.82);
        grounded.name = `visual-actor-${entry.id}`;
        grounded.userData.isSimActor = true;

        const actor = this.officerActors[idx];
        if (actor) {
          actor.mesh = grounded;
          const wp = actor.waypoints[0];
          const y = this.ground.heightAt(wp.x, wp.z) ?? 118;
          grounded.position.set(wp.x, y, wp.z);
          this.rootGroup.add(grounded);
        }
      }, undefined, (err) => {
        console.warn(`[TownSimulationVisualBridge] Could not load ${entry.url}:`, err);
      });
    });

    // 2. Load Construction Workers (3-man repair team)
    const workerModels = [
      { name: 'Jack Zimmermann', role: 'carpenter', url: '/runtime/NPC/worker_carpenter.glb', offset: { x: -44, z: -18 } },
      { name: 'Arthur Vance', role: 'foreman', url: '/runtime/NPC/worker_foreman.glb', offset: { x: -46, z: -19 } },
      { name: 'Ned Higgins', role: 'helper', url: '/runtime/NPC/worker_helper.glb', offset: { x: -45, z: -21 } }
    ];

    workerModels.forEach((w) => {
      this.loader.load(w.url, (gltf) => {
        if (this.disposed || this.signal?.aborted) {
          disposeObjectResources(gltf.scene);
          return;
        }
        const grounded = groundAndScaleModel(gltf.scene, 1.80);
        grounded.name = `visual-worker-${w.role}`;
        grounded.userData.isSimActor = true;
        const y = this.ground.heightAt(w.offset.x, w.offset.z) ?? 118;
        grounded.position.set(w.offset.x, y, w.offset.z);
        this.rootGroup.add(grounded);
        this.workerMeshes.push(grounded);
      }, undefined, (err) => {
        console.warn(`[TownSimulationVisualBridge] Could not load ${w.url}:`, err);
      });
    });

    // 3. Load Delivery Wagon (1899 Delivery Wagon)
    this.loader.load('/runtime/vehicles/vehicle_delivery_wagon_1899.glb', (gltf) => {
      if (this.disposed || this.signal?.aborted) {
        disposeObjectResources(gltf.scene);
        return;
      }
      const grounded = groundAndScaleModel(gltf.scene, 2.35);
      grounded.name = 'visual-vehicle-delivery-wagon';
      grounded.userData.isSimActor = true;
      const wx = -72.0;
      const wz = 48.0;
      const wy = this.ground.heightAt(wx, wz) ?? 118;
      grounded.position.set(wx, wy, wz);
      grounded.rotation.y = Math.PI / 4;
      this.rootGroup.add(grounded);
      this.wagonMesh = grounded;
    }, undefined, (err) => {
      console.warn('[TownSimulationVisualBridge] Could not load delivery wagon:', err);
    });

    // 4. Load Undertaker Silas Graves
    this.loader.load('/runtime/NPC/undertaker_silas.glb', (gltf) => {
      if (this.disposed || this.signal?.aborted) {
        disposeObjectResources(gltf.scene);
        return;
      }
      const grounded = groundAndScaleModel(gltf.scene, 1.84);
      grounded.name = 'visual-actor-undertaker-silas';
      grounded.userData.isSimActor = true;
      const ux = 22.0;
      const uz = -38.0;
      const uy = this.ground.heightAt(ux, uz) ?? 118;
      grounded.position.set(ux, uy, uz);
      this.rootGroup.add(grounded);
      this.undertakerMesh = grounded;
    }, undefined, (err) => {
      console.warn('[TownSimulationVisualBridge] Could not load undertaker:', err);
    });

    // 5. Load Cargo Props (Dock & Shop Delivery Props)
    const cargoProps = [
      { url: '/runtime/interiors/props/prop_cargo_crate_wood.glb', height: 0.85, pos: { x: -78.0, z: 52.0 } },
      { url: '/runtime/interiors/props/prop_cargo_barrel_whiskey.glb', height: 0.95, pos: { x: -24.0, z: 14.5 } },
      { url: '/runtime/interiors/props/prop_cargo_sack_flour.glb', height: 0.55, pos: { x: -77.0, z: 53.5 } },
      { url: '/runtime/interiors/props/prop_cargo_parcel_medicine.glb', height: 0.45, pos: { x: -18.5, z: 9.5 } },
      { url: '/runtime/interiors/props/prop_cargo_crate_contraband.glb', height: 0.80, pos: { x: -33.0, z: 28.0 } }
    ];

    cargoProps.forEach((prop, idx) => {
      this.loader.load(prop.url, (gltf) => {
        if (this.disposed || this.signal?.aborted) {
          disposeObjectResources(gltf.scene);
          return;
        }
        const grounded = groundAndScaleModel(gltf.scene, prop.height);
        grounded.name = `visual-prop-cargo-${idx}`;
        const y = this.ground.heightAt(prop.pos.x, prop.pos.z) ?? 118;
        grounded.position.set(prop.pos.x, y, prop.pos.z);
        this.cargoPropsGroup.add(grounded);
      }, undefined, (err) => {
        console.warn(`[TownSimulationVisualBridge] Could not load prop ${prop.url}:`, err);
      });
    });
  }

  public update(deltaSeconds: number): void {
    if (this.disposed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;

    const state = this.simManager.getState();

    // 1. Update Officer Actors (Visibility & Patrol Walk)
    for (const actor of this.officerActors) {
      const officerState = state.police.officers.find(o => o.id === actor.id);
      if (!actor.mesh) continue;

      if (!officerState || officerState.status !== 'active') {
        actor.mesh.visible = false;
        continue;
      }

      actor.mesh.visible = true;

      // Waypoint Patrol Animation
      if (actor.waypoints.length >= 2) {
        const currentWp = actor.waypoints[actor.currentWaypointIndex];
        const nextIdx = (actor.currentWaypointIndex + 1) % actor.waypoints.length;
        const nextWp = actor.waypoints[nextIdx];

        const dx = nextWp.x - currentWp.x;
        const dz = nextWp.z - currentWp.z;
        const segDist = Math.hypot(dx, dz);

        if (segDist > 0.01) {
          actor.progress += (actor.speed * deltaSeconds) / segDist;
          if (actor.progress >= 1.0) {
            actor.progress = 0;
            actor.currentWaypointIndex = nextIdx;
          }

          const curX = currentWp.x + dx * actor.progress;
          const curZ = currentWp.z + dz * actor.progress;
          const curY = this.ground.heightAt(curX, curZ) ?? actor.mesh.position.y;

          actor.mesh.position.set(curX, curY, curZ);
          actor.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
    }

    // 2. Update Construction Workers (Idle base vs active repair site)
    if (this.workerMeshes.length >= 3) {
      const isRepairing = state.buildings.repairTeam.status === 'repairing';
      const activeTicket = state.buildings.repairTeam.activeTicketId;

      // Coordinates for repair locations
      let targetX = -45.0;
      let targetZ = -19.0;

      if (isRepairing && activeTicket) {
        if (activeTicket.includes('saloon')) {
          targetX = -26.0;
          targetZ = 16.0;
        } else if (activeTicket.includes('store') || activeTicket.includes('general')) {
          targetX = -19.0;
          targetZ = 12.0;
        } else if (activeTicket.includes('station')) {
          targetX = -70.0;
          targetZ = 45.0;
        }
      }

      const offsets = [
        { dx: 0, dz: 0 },
        { dx: -1.2, dz: -0.5 },
        { dx: 1.1, dz: 0.6 }
      ];

      this.workerMeshes.forEach((mesh, idx) => {
        const off = offsets[idx % offsets.length];
        const wx = targetX + off.dx;
        const wz = targetZ + off.dz;
        const wy = this.ground.heightAt(wx, wz) ?? mesh.position.y;
        mesh.position.set(wx, wy, wz);
      });
    }

    // 3. Update Delivery Wagon
    if (this.wagonMesh) {
      const wagonState = state.trade.deliveryWagon;
      // Slight motion or positioning along delivery route
      const t = Math.max(0, wagonState.nextDeliverySeconds % 180) / 180;
      const startX = -82.0;
      const endX = -30.0;
      const curX = startX + (endX - startX) * (1 - t);
      const curZ = 48.0 - (1 - t) * 32.0;
      const curY = this.ground.heightAt(curX, curZ) ?? this.wagonMesh.position.y;

      this.wagonMesh.position.set(curX, curY, curZ);
      this.wagonMesh.visible = wagonState.status !== 'idle';
    }

    // 4. Update Undertaker Silas Graves
    if (this.undertakerMesh) {
      const undertakerState = state.cleanliness.undertaker;
      if (undertakerState.status === 'hauling') {
        this.undertakerMesh.visible = true;
        // Positioned en route or at cleanup
      } else {
        // Graveyard baseline
        this.undertakerMesh.visible = true;
        const gy = this.ground.heightAt(22.0, -38.0) ?? 118;
        this.undertakerMesh.position.set(22.0, gy, -38.0);
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    disposeObjectResources(this.rootGroup);
    this.scene.remove(this.rootGroup);
    this.officerActors = [];
    this.workerMeshes = [];
  }
}
