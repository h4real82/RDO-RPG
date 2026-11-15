import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector3
} from 'three';
import { FaunaState, FaunaType, NestStateEnum } from '@rdo-rpg/shared';
import { AvianBehaviorTree, type AvianAgentContext } from './AvianBehaviorTree';

export interface RescuedPetEvent {
  petId: string;
  species: 'cat' | 'dog';
  loyalty: number;
}

export interface FaunaManagerCallbacks {
  onPetRescued?: (event: RescuedPetEvent) => void;
  onEagleShot?: (eagleId: string) => void;
}

/**
 * Three.js Fauna & Avifauna Manager
 * Controls 3D visual representations of raptors, waterfowls, nests,
 * and stray companions in Valentine.
 */
export class FaunaManager {
  private tree = new AvianBehaviorTree();
  private agents = new Map<string, AvianAgentContext>();
  private rootGroup = new Group();
  private hitMeshes: Mesh[] = [];

  constructor(
    private scene: Scene,
    private callbacks: FaunaManagerCallbacks = {}
  ) {
    this.rootGroup.name = 'fauna_root';
    this.scene.add(this.rootGroup);
    this.spawnDefaultValentineWildlife();
  }

  /**
   * Spawns fallback procedural procedural representations for testing/simulation
   */
  public spawnDefaultValentineWildlife(): void {
    // 1. Soaring Buzzard
    this.spawnBird({
      id: 'buzzard_01',
      type: FaunaType.BUZZARD,
      position: new Vector3(580, 42, 480),
      altitude: 42
    });

    // 2. Kidnapping Golden Eagle with a Cat in talons
    const catGroup = this.createCatMesh('stray_cat_victim');
    const eagle = this.spawnBird({
      id: 'golden_eagle_01',
      type: FaunaType.EAGLE,
      position: new Vector3(720, 18, 380),
      altitude: 50,
      carriedGroup: catGroup,
      carriedId: 'stray_cat_victim'
    });

    // 3. Stork Nest on Church
    this.spawnNest({
      id: 'nest_church',
      species: FaunaType.STORK,
      position: new Vector3(625, 16.5, 180),
      eggCount: 3
    });
  }

  /**
   * Spawn an avian agent with 3D group and hit volume
   */
  public spawnBird(params: {
    id: string;
    type: FaunaType;
    position: Vector3;
    altitude: number;
    carriedGroup?: Group;
    carriedId?: string;
  }): AvianAgentContext {
    const group = new Group();
    group.name = `avian_${params.id}`;
    group.position.copy(params.position);

    // Procedural bird visual mesh (Wings + Torso + Head + Beak)
    const bodyMat = new MeshStandardMaterial({
      color: params.type === FaunaType.EAGLE ? 0x4a2e18 : 0x6e5238,
      roughness: 0.8
    });
    const wingMat = new MeshStandardMaterial({
      color: params.type === FaunaType.EAGLE ? 0x2e1a0b : 0x543c26,
      roughness: 0.7
    });

    // Torso
    const torso = new Mesh(new CylinderGeometry(0.2, 0.35, 1.2, 8), bodyMat);
    torso.rotation.x = Math.PI / 2;
    group.add(torso);

    // Head
    const headMat = new MeshStandardMaterial({
      color: params.type === FaunaType.EAGLE ? 0xeeeeee : 0x543c26,
      roughness: 0.5
    });
    const head = new Mesh(new SphereGeometry(0.25, 8, 8), headMat);
    head.position.set(0, 0.2, 0.7);
    group.add(head);

    // Left & Right Wings
    const wingGeo = new BoxGeometry(1.6, 0.05, 0.6);
    const wingL = new Mesh(wingGeo, wingMat);
    wingL.position.set(-0.9, 0.1, 0);
    const wingR = new Mesh(wingGeo, wingMat);
    wingR.position.set(0.9, 0.1, 0);
    group.add(wingL);
    group.add(wingR);

    // Hitbox Mesh for Bullet Raycasting
    const hitBoxMat = new MeshStandardMaterial({ visible: false });
    const hitMesh = new Mesh(new SphereGeometry(1.4, 8, 8), hitBoxMat);
    hitMesh.name = `hit_${params.id}`;
    hitMesh.userData = { agentId: params.id, type: params.type };
    group.add(hitMesh);
    this.hitMeshes.push(hitMesh);

    if (params.carriedGroup) {
      this.rootGroup.add(params.carriedGroup);
    }

    const agent: AvianAgentContext = {
      id: params.id,
      type: params.type,
      group,
      state: FaunaState.SOARING,
      position: params.position.clone(),
      velocity: new Vector3(4, 0, 0),
      heading: 0,
      pitch: 0,
      roll: 0,
      soarAltitude: params.altitude,
      isDead: false,
      wingFoldAmount: 0,
      carriedGroup: params.carriedGroup,
      carriedId: params.carriedId
    };

    this.rootGroup.add(group);
    this.agents.set(params.id, agent);
    return agent;
  }

  /**
   * Replaces procedural placeholder visuals with an imported GLB model
   */
  public attachModel(agentId: string, customModel: Group): void {
    const agent = this.agents.get(agentId);
    if (!agent || !customModel) return;
    for (const child of agent.group.children) {
      if (child.name !== `hit_${agentId}`) {
        child.visible = false;
      }
    }
    agent.group.add(customModel);
  }

  /**
   * Spawn interactive Nest Prop
   */
  public spawnNest(params: {
    id: string;
    species: FaunaType;
    position: Vector3;
    eggCount: number;
  }): Group {
    const nestGroup = new Group();
    nestGroup.name = `nest_${params.id}`;
    nestGroup.position.copy(params.position);

    // Nest bowl
    const nestMat = new MeshStandardMaterial({ color: 0x5a422a, roughness: 0.95 });
    const bowl = new Mesh(new CylinderGeometry(0.9, 0.5, 0.35, 12), nestMat);
    nestGroup.add(bowl);

    // Eggs inside nest
    const eggMat = new MeshStandardMaterial({ color: 0xc2d4c0, roughness: 0.4 });
    for (let i = 0; i < params.eggCount; i++) {
      const angle = (i / Math.max(1, params.eggCount)) * Math.PI * 2;
      const egg = new Mesh(new SphereGeometry(0.12, 8, 8), eggMat);
      egg.scale.set(1, 1.4, 1);
      egg.position.set(Math.cos(angle) * 0.25, 0.15, Math.sin(angle) * 0.25);
      nestGroup.add(egg);
    }

    this.rootGroup.add(nestGroup);
    return nestGroup;
  }

  /**
   * Create a 3D stray cat mesh
   */
  public createCatMesh(name: string): Group {
    const cat = new Group();
    cat.name = name;
    const mat = new MeshStandardMaterial({ color: 0xd9822b, roughness: 0.8 }); // Orange Tabby
    const body = new Mesh(new BoxGeometry(0.3, 0.25, 0.55), mat);
    cat.add(body);
    const head = new Mesh(new SphereGeometry(0.16, 8, 8), mat);
    head.position.set(0, 0.15, 0.3);
    cat.add(head);
    return cat;
  }

  /**
   * Test bullet raycast against flying raptors (specifically the golden eagle)
   */
  public checkGunshot(raycaster: Raycaster): {
    hit: boolean;
    eagleId?: string;
    freedPet: boolean;
  } {
    if (!raycaster || this.hitMeshes.length === 0) {
      return { hit: false, freedPet: false };
    }

    try {
      this.rootGroup.updateMatrixWorld(true);
      const intersects = raycaster.intersectObjects(this.hitMeshes, false);
      if (intersects.length > 0) {
        const hitObj = intersects[0].object as Mesh;
        const agentId = hitObj.userData.agentId as string;
        const agent = this.agents.get(agentId);

        if (agent && agent.type === FaunaType.EAGLE && !agent.isDead) {
          const { freedPrey, freedId } = this.tree.triggerEagleHit(agent);
          this.callbacks.onEagleShot?.(agent.id);

          if (freedPrey) {
            this.callbacks.onPetRescued?.({
              petId: freedId || 'rescued_cat_01',
              species: 'cat',
              loyalty: 100
            });
          }

          return { hit: true, eagleId: agent.id, freedPet: freedPrey };
        }
      }
    } catch (err) {
      console.error('[FaunaManager] Error in checkGunshot raycast:', err);
    }

    return { hit: false, freedPet: false };
  }

  /**
   * Update all agents in the 3D scene
   */
  public update(delta: number, elapsed: number): void {
    const clampedDelta = Math.min(delta, 0.1);
    for (const agent of this.agents.values()) {
      this.tree.update(agent, clampedDelta, elapsed);
    }
  }

  public getAgent(id: string): AvianAgentContext | undefined {
    return this.agents.get(id);
  }

  /**
   * Clean up all Three.js resources
   */
  public dispose(): void {
    try {
      this.rootGroup.traverse(obj => {
        if (obj instanceof Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach(m => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      this.scene.remove(this.rootGroup);
      this.agents.clear();
      this.hitMeshes = [];
    } catch (err) {
      console.error('[FaunaManager] Error disposing resources:', err);
    }
  }
}
