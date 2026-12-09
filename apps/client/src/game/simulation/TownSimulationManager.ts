import {
  TownSimulationEngine,
  type TownSimulationState,
  DEFAULT_TOWN_SIMULATION_STATE
} from '@rdo-rpg/shared';
import { AdminLogicStore } from '../../app/AdminLogicStore';

export type TownSimulationListener = (state: TownSimulationState) => void;

export class TownSimulationManager {
  private static instance?: TownSimulationManager;

  public static getInstance(): TownSimulationManager {
    if (!TownSimulationManager.instance) {
      TownSimulationManager.instance = new TownSimulationManager();
    }
    return TownSimulationManager.instance;
  }

  private engine: TownSimulationEngine;
  private listeners: TownSimulationListener[] = [];
  private syncWithStore = true;
  private readonly store?: AdminLogicStore;
  private secondsSinceCheckpoint = 0;

  constructor(initialState?: TownSimulationState, options: { isolated?: boolean } = {}) {
    const store = options.isolated ? undefined : AdminLogicStore.getInstance();
    this.store = store;
    const storedSim = store?.getTownSimulation();
    this.engine = new TownSimulationEngine(initialState ?? storedSim ?? DEFAULT_TOWN_SIMULATION_STATE);

    // Sync changes from AdminLogicStore if store changes
    store?.subscribe(() => {
      if (this.syncWithStore) {
        const updated = store.getTownSimulation();
        // If external store state changed, update engine if timestamp is newer
        if (updated && updated.timestamp > this.engine.getState().timestamp) {
          this.replaceState(updated);
        }
      }
    });
  }

  public getState(): Readonly<TownSimulationState> {
    return this.engine.getState();
  }

  public setMountWasteCount(count: number): void {
    this.engine.setMountWasteCount(count);
    this.notify();
  }

  public subscribe(listener: TownSimulationListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify(): void {
    const state = this.engine.getState();
    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (err) {
        console.error('[TownSimulationManager] Listener error:', err);
      }
    }
  }

  public update(deltaSeconds: number): TownSimulationState {
    const updated = this.engine.tick(deltaSeconds);
    this.secondsSinceCheckpoint += deltaSeconds;
    if (this.secondsSinceCheckpoint >= 1) this.checkpoint();
    this.notify();
    return updated;
  }

  public damageBuilding(buildingId: string, amount: number): number {
    const res = this.engine.damageBuilding(buildingId, amount);
    this.syncToStore();
    return res;
  }

  public repairBuildingInstant(buildingId: string): void {
    this.engine.repairBuildingInstant(buildingId);
    this.syncToStore();
  }

  public killOfficer(officerId: string): boolean {
    const res = this.engine.killOfficer(officerId);
    this.syncToStore();
    return res;
  }

  public reviveOfficer(officerId: string): boolean {
    const res = this.engine.reviveOfficerInstant(officerId);
    this.syncToStore();
    return res;
  }

  public spawnDrunkNpc(): void {
    this.engine.spawnDrunkNpc();
    this.syncToStore();
  }

  public removeDrunkNpc(): void {
    this.engine.removeDrunkNpc();
    this.syncToStore();
  }

  public simulateShootout(options?: { officerAdvantage?: boolean }) {
    const res = this.engine.simulateShootout(options);
    this.syncToStore();
    return res;
  }

  public addDirtyDishes(amount: number): number {
    const res = this.engine.addDirtyDishes(amount);
    this.syncToStore();
    return res;
  }

  public cleanDishes(amount: number): number {
    const res = this.engine.cleanDishes(amount);
    this.syncToStore();
    return res;
  }

  public spawnAggressiveNpc(): void {
    this.engine.spawnAggressiveNpc();
    this.syncToStore();
  }

  public removeAggressiveNpc(): void {
    this.engine.removeAggressiveNpc();
    this.syncToStore();
  }

  public registerCorpse(position?: { x: number; y: number; z: number }): void {
    this.engine.registerCorpse(position ?? { x: -25, y: 0, z: 10 });
    this.syncToStore();
  }

  public toggleSpecialFigure(figureId: string, active?: boolean): boolean {
    const res = this.engine.toggleSpecialFigure(figureId, active);
    this.syncToStore();
    return res;
  }

  public resetToNewGame(): TownSimulationState {
    const res = this.engine.resetToNewGame();
    this.syncToStore();
    return res;
  }

  public replaceState(state: TownSimulationState): void {
    const drivable = this.engine.wagonDrivable;
    this.engine = new TownSimulationEngine(state);
    this.engine.wagonDrivable = drivable;
    this.notify();
  }

  public setWagonDrivable(drivable: boolean): void {
    this.engine.wagonDrivable = drivable;
  }

  public setRepairWorkersReady(ready: boolean): void {
    this.engine.repairWorkersReady = ready;
  }

  public dispatchWagon(): boolean {
    const dispatched = this.engine.dispatchWagon();
    if (dispatched) this.syncToStore();
    return dispatched;
  }

  public checkpoint(): void {
    this.secondsSinceCheckpoint = 0;
    if (!this.store) return;
    this.syncWithStore = false;
    try {
      this.store.setTownSimulation(this.engine.getState());
    } finally {
      this.syncWithStore = true;
    }
  }

  private syncToStore(): void {
    this.checkpoint();
    this.notify();
  }
}
