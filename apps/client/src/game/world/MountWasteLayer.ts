import { Group, Vector3, type Object3D } from 'three';
import { canReachMountWaste, type MountWasteMarker, type MountWasteResult, type PairPosition } from '@rdo-rpg/shared';
import type { MountWastePort } from '../sessions/MountWastePort';
import { disposeObjectResources } from './ResourceDisposer';

export const STREET_CLEANING_ASSET = '/runtime/player-models/props/street-cleaning.glb';
export const STREET_CLEANER_ASSET = '/runtime/NPC/worker_helper.glb';

interface CleanupTask { marker: MountWasteMarker; progress: number; }
interface WorkerTask extends CleanupTask { stand: PairPosition; }
const cleaningSeconds = 1.65;

export class MountWasteLayer {
  readonly root = new Group();
  readonly handContact = new Vector3();
  private readonly marks = new Map<string, { data: MountWasteMarker; mesh: Object3D }>();
  private readonly pendingCleanup = new Set<string>();
  private readonly pile: Object3D;
  private readonly playerTool: Object3D;
  private readonly workerTool: Object3D;
  private readonly stop: (() => void) | undefined;
  private playerTask?: CleanupTask;
  private workerTask?: WorkerTask;
  private workerPosition?: PairPosition;
  private workerDelay = 15;
  private workerStep = 0;
  private clock = 0;
  private retryAt = 0;
  private working = false;
  private disposed = false;
  private readonly operations: (() => Promise<MountWasteResult>)[] = [];

  constructor(
    private readonly assets: Group,
    private readonly worker: Group,
    private readonly port: MountWastePort,
    private readonly notify: (count: number) => void,
    private readonly move: (from: PairPosition, to: PairPosition) => PairPosition | undefined,
    private readonly getWorkerStart: () => PairPosition | undefined,
  ) {
    const pile = assets.getObjectByName('mount-waste');
    const shovel = assets.getObjectByName('street-shovel');
    if (!pile || !shovel) throw new Error('Modelle für die Straßenreinigung fehlen.');
    this.pile = pile;
    this.playerTool = shovel.clone(true);
    this.workerTool = shovel.clone(true);
    this.playerTool.visible = this.workerTool.visible = worker.visible = false;
    this.root.add(this.playerTool, this.workerTool, worker);
    this.stop = port.observe?.(snapshot => this.install(snapshot));
  }

  initialize(): Promise<void> { return this.port.list().then(snapshot => this.install(snapshot)); }
  get size(): number { return this.marks.size; }
  get workerPhase(): 'wait' | 'travel' | 'cleaning' | 'idle' {
    if (this.workerTask) return this.workerTask.progress > 0 ? 'cleaning' : 'travel';
    return this.size ? 'wait' : 'idle';
  }
  get cleaning(): boolean { return Boolean(this.playerTask); }
  get playerProgress(): number { return this.playerTask?.progress ?? 0; }
  get playerTarget(): MountWasteMarker | undefined { return this.playerTask?.marker; }

  add(marker: MountWasteMarker): void {
    this.operations.push(() => this.port.add(marker));
    this.process();
  }

  nearby(position: PairPosition): MountWasteMarker | undefined {
    let nearest: MountWasteMarker | undefined;
    let distance = Infinity;
    for (const { data } of this.marks.values()) {
      if (this.pendingCleanup.has(data.id) || !canReachMountWaste(position, data)) continue;
      const next = Math.hypot(data.position.x - position.x, data.position.z - position.z);
      if (next < distance && this.move(position, data.position)) { distance = next; nearest = data; }
    }
    return nearest;
  }

  beginCleaning(position: PairPosition): boolean {
    if (this.playerTask) return true;
    const marker = this.nearby(position);
    if (!marker) return false;
    this.playerTask = { marker, progress: 0 };
    return true;
  }

  update(seconds: number, player: PairPosition, allowPlayerAction: boolean, active: boolean): void {
    const dt = Math.min(.1, Math.max(0, seconds));
    this.clock += dt;
    this.process();
    this.playerTool.visible = false;
    if (this.playerTask) {
      const task = this.playerTask;
      if (!allowPlayerAction || !this.marks.has(task.marker.id) || !canReachMountWaste(player, task.marker)) this.playerTask = undefined;
      else {
        task.progress += dt / cleaningSeconds;
        this.placeTool(this.playerTool, player, task.marker.position, task.progress);
        this.playerTool.getWorldPosition(this.handContact);
        if (task.progress >= 1) {
          this.finish(task, 'player', player);
          this.playerTask = undefined;
        }
      }
    }
    if (active && this.port.canAssignCleaner()) this.updateWorker(dt);
    else if (!this.port.canAssignCleaner()) {
      this.workerTask = undefined;
      this.worker.visible = this.workerTool.visible = false;
    }
  }

  private install(snapshot: MountWasteResult): void {
    if (this.disposed) return;
    const expected = new Set(snapshot.objects.map(mark => mark.id));
    for (const [id, mark] of this.marks) {
      if (!expected.has(id)) {
        mark.mesh.removeFromParent();
        this.marks.delete(id);
      }
    }
    for (const data of snapshot.objects) {
      if (this.marks.has(data.id)) continue;
      const mesh = this.pile.clone(true);
      mesh.position.set(data.position.x, data.position.y + .008, data.position.z);
      mesh.userData.mountWasteId = data.id;
      this.root.add(mesh);
      this.marks.set(data.id, { data, mesh });
    }
    this.notify(this.marks.size);
  }

  private process(): void {
    if (this.disposed || this.working || !this.operations.length || this.clock < this.retryAt) return;
    this.working = true;
    void this.operations[0]().then(snapshot => {
      this.operations.shift();
      this.install(snapshot);
    }).catch(error => {
      this.retryAt = this.clock + 2.5;
      console.warn('Die Änderung an der Straßenhygiene wird erneut versucht.', error);
    }).finally(() => { this.working = false; });
  }

  private finish(task: CleanupTask, actor: 'player' | 'town', position: PairPosition): void {
    const action = { id: task.marker.id, actor, position: { ...position } };
    if (this.pendingCleanup.has(action.id)) return;
    this.pendingCleanup.add(action.id);
    this.operations.push(async () => {
      const snapshot = await this.port.clean(action);
      this.pendingCleanup.delete(action.id);
      return snapshot;
    });
  }

  private updateWorker(dt: number): void {
    this.workerTool.visible = false;
    if (!this.marks.size) {
      this.workerTask = undefined;
      this.workerDelay = 15;
      return;
    }
    if (this.workerTask && !this.marks.has(this.workerTask.marker.id)) this.workerTask = undefined;
    if (!this.workerTask) {
      this.workerDelay -= dt;
      if (this.workerDelay > 0) return;
      this.workerPosition ??= this.getWorkerStart();
      const from = this.workerPosition;
      if (!from) return;
      for (const { data: marker } of this.marks.values()) {
        if (this.pendingCleanup.has(marker.id)) continue;
        const separation = Math.max(.01, Math.hypot(from.x - marker.position.x, from.z - marker.position.z));
        const stand = this.move(from, {
          x: marker.position.x + (from.x - marker.position.x) / separation * .72,
          y: marker.position.y, z: marker.position.z + (from.z - marker.position.z) / separation * .72,
        });
        if (stand && canReachMountWaste(stand, marker)) {
          this.workerTask = { marker, stand, progress: 0 };
          break;
        }
      }
      if (!this.workerTask) { this.workerDelay = 3; return; }
    }
    const task = this.workerTask, from = this.workerPosition!;
    const dx = task.stand.x - from.x, dz = task.stand.z - from.z, distance = Math.hypot(dx, dz);
    this.worker.visible = true;
    if (distance > .09) {
      const step = Math.min(distance, dt * 2.5);
      const next = this.move(from, { x: from.x + dx / distance * step, y: from.y, z: from.z + dz / distance * step });
      if (!next) { this.workerTask = undefined; this.workerDelay = 3; return; }
      this.workerPosition = next;
      this.workerStep += step * 7;
      this.worker.position.set(next.x, next.y + Math.abs(Math.sin(this.workerStep)) * .025, next.z);
      this.worker.rotation.set(0, Math.atan2(dx, dz), .027 * Math.sin(this.workerStep));
      return;
    }
    task.progress += dt / cleaningSeconds;
    this.worker.rotation.set(.32 * Math.sin(task.progress * Math.PI), Math.atan2(task.marker.position.x - from.x, task.marker.position.z - from.z), 0);
    this.placeTool(this.workerTool, from, task.marker.position, task.progress);
    if (task.progress >= 1) {
      this.finish(task, 'town', from);
      this.workerTask = undefined;
      this.workerDelay = 6;
    }
  }

  private placeTool(tool: Object3D, position: PairPosition, target: PairPosition, progress: number): void {
    const yaw = Math.atan2(target.x - position.x, target.z - position.z);
    const down = Math.sin(Math.min(1, progress) * Math.PI);
    tool.visible = true;
    tool.position.set(position.x + Math.sin(yaw) * .37, position.y + .82 - down * .23, position.z + Math.cos(yaw) * .37);
    tool.rotation.set(-.52 - down * .47, yaw, 0, 'YXZ');
  }

  dispose(): void {
    this.disposed = true;
    this.stop?.();
    this.root.removeFromParent();
    this.root.clear();
    this.operations.length = 0;
    disposeObjectResources(this.assets);
    disposeObjectResources(this.worker);
  }
}
