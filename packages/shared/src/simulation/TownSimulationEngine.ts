import type {
  TownSimulationState,
  PoliceOfficerState,
  BuildingRepairTicket,
  CorpseCleanupTicket
} from './types';
import {
  DEFAULT_TOWN_SIMULATION_STATE,
  RESPAWN_INTERVAL_LADDER_MINUTES,
  ALL_VALENTINE_BUILDING_IDS
} from './constants.js';

export interface ShootoutResult {
  winner: 'police' | 'outlaw';
  officerCasualtyId?: string;
  npcCasualtyId?: string;
  message: string;
}

export function deliveryTransition(status: TownSimulationState['trade']['deliveryWagon']['status'], drivable: boolean) {
  if (status === 'unloading') return 'idle';
  if (status === 'idle' && drivable) return 'en_route';
  return 'unloading';
}

export class TownSimulationEngine {
  public wagonDrivable = false;
  public repairWorkersReady = true;
  private state: TownSimulationState;

  constructor(initialState?: TownSimulationState) {
    this.state = initialState
      ? JSON.parse(JSON.stringify(initialState))
      : JSON.parse(JSON.stringify(DEFAULT_TOWN_SIMULATION_STATE));
  }

  public getState(): Readonly<TownSimulationState> {
    return this.state;
  }

  public resetToNewGame(): TownSimulationState {
    this.state = JSON.parse(JSON.stringify(DEFAULT_TOWN_SIMULATION_STATE));
    this.state.timestamp = Date.now();
    return this.state;
  }

  /**
   * Main deterministic simulation tick.
   * @param deltaSeconds Time elapsed in seconds.
   */
  public tick(deltaSeconds: number): TownSimulationState {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
      return this.state;
    }

    this.state.timestamp += Math.round(deltaSeconds * 1000);

    this.tickPolice(deltaSeconds);
    this.tickBuildingsAndRepairs(deltaSeconds);
    this.tickCleanlinessAndCorpseCleanup(deltaSeconds);
    this.tickTradeAndLogistics(deltaSeconds);
    this.tickSocialAndChaos(deltaSeconds);

    return this.state;
  }

  // --- Subsystem 1: Police & Protection ---

  private tickPolice(deltaSeconds: number): void {
    let activeCount = 0;

    for (const officer of this.state.police.officers) {
      if (officer.status === 'dead' || officer.status === 'respawning') {
        officer.respawnRemainingSec -= deltaSeconds;
        if (officer.respawnRemainingSec <= 0) {
          officer.status = 'active';
          officer.respawnRemainingSec = 0;
          officer.activeServiceSecondsWithoutIncident = 0;
        }
      }

      if (officer.status === 'active') {
        activeCount++;
        officer.activeServiceSecondsWithoutIncident += deltaSeconds;

        // De-escalation rule: 10 minutes (600s) active without dying drops 1 ladder step
        if (officer.activeServiceSecondsWithoutIncident >= 600 && officer.currentLadderIndex > 0) {
          officer.currentLadderIndex--;
          officer.activeServiceSecondsWithoutIncident = 0;
        }
      }
    }

    // Each active officer contributes exactly +25%
    this.state.police.protectionLevel = Math.min(100, Math.max(0, activeCount * 25));
  }

  public killOfficer(officerId: string): boolean {
    const officer = this.state.police.officers.find(o => o.id === officerId);
    if (!officer || officer.status !== 'active') return false;

    officer.status = 'dead';
    officer.deathCount++;
    officer.activeServiceSecondsWithoutIncident = 0;

    // Ladder index: 0 -> 1m, 1 -> 2m, 2 -> 4m, 3 -> 8m, 4 -> 16m, 5 -> 32m, 6 -> 64m
    const ladderMinutes = RESPAWN_INTERVAL_LADDER_MINUTES[
      Math.min(officer.currentLadderIndex, RESPAWN_INTERVAL_LADDER_MINUTES.length - 1)
    ];
    officer.respawnRemainingSec = ladderMinutes * 60;

    // Increment ladder step for subsequent deaths (capped at max ladder index)
    if (officer.currentLadderIndex < RESPAWN_INTERVAL_LADDER_MINUTES.length - 1) {
      officer.currentLadderIndex++;
    }

    // Effect on social dynamic: Police officer death raises NPC violence & aggression (+1 aggressive NPC)
    this.state.social.aggressiveCount = Math.min(10, this.state.social.aggressiveCount + 1);

    this.recalculatePoliceProtection();
    this.recalculateChaos();
    this.recalculatePrices();
    return true;
  }

  public reviveOfficerInstant(officerId: string): boolean {
    const officer = this.state.police.officers.find(o => o.id === officerId);
    if (!officer || officer.status === 'active') return false;

    officer.status = 'active';
    officer.respawnRemainingSec = 0;
    officer.activeServiceSecondsWithoutIncident = 0;

    this.recalculatePoliceProtection();
    this.recalculateChaos();
    this.recalculatePrices();
    return true;
  }

  private recalculatePoliceProtection(): void {
    const activeCount = this.state.police.officers.filter(o => o.status === 'active').length;
    this.state.police.protectionLevel = Math.min(100, Math.max(0, activeCount * 25));
  }

  // --- Subsystem 2: Chaos & Factors ---

  private tickSocialAndChaos(deltaSeconds: number): void {
    // Social harmony degradation by drunks and aggression
    const drunkImpact = this.state.social.drunkCount * 4;
    const aggressiveImpact = this.state.social.aggressiveCount * 10;
    const chaosImpact = this.state.chaos.chaosLevel * 0.2;

    this.state.social.socialHarmony = Math.max(0, Math.min(100,
      100 - drunkImpact - aggressiveImpact - chaosImpact
    ));

    // Threshold flip: if socialHarmony < aggressionThreshold, drunks flip into aggression
    if (this.state.social.socialHarmony < this.state.social.aggressionThreshold && this.state.social.drunkCount > 0) {
      const flipCount = Math.min(this.state.social.drunkCount, Math.ceil(deltaSeconds * 0.5));
      if (flipCount > 0) {
        this.state.social.drunkCount -= flipCount;
        this.state.social.aggressiveCount += flipCount;
      }
    }

    this.recalculateChaos();
    this.recalculatePrices();
  }

  private recalculateChaos(): void {
    const policePenalty = Math.max(0, (100 - this.state.police.protectionLevel) * 0.4);
    const drunkNpcPenalty = Math.min(30, this.state.social.drunkCount * 5);
    const aggressiveNpcPenalty = Math.min(45, this.state.social.aggressiveCount * 12);
    const specialFiguresPenalty = this.state.chaos.activeSpecialFigures.includes('gremlin') ? 25 : 0;

    this.state.chaos.penalties = {
      policePenalty,
      drunkNpcPenalty,
      aggressiveNpcPenalty,
      specialFiguresPenalty
    };

    this.state.chaos.chaosLevel = Math.min(100, Math.max(0,
      Math.round(policePenalty + drunkNpcPenalty + aggressiveNpcPenalty + specialFiguresPenalty)
    ));
  }

  public toggleSpecialFigure(figureId: string, active?: boolean): boolean {
    const index = this.state.chaos.activeSpecialFigures.indexOf(figureId);
    const isCurrentlyActive = index !== -1;
    const shouldBeActive = active !== undefined ? active : !isCurrentlyActive;

    if (shouldBeActive && !isCurrentlyActive) {
      this.state.chaos.activeSpecialFigures.push(figureId);
    } else if (!shouldBeActive && isCurrentlyActive) {
      this.state.chaos.activeSpecialFigures.splice(index, 1);
    }

    this.recalculateChaos();
    return shouldBeActive;
  }

  // --- Subsystem 3: Building Health & Sequential Repairs ---

  public damageBuilding(buildingId: string, amount: number): number {
    const current = this.state.buildings.buildingHealth[buildingId] ?? 100;
    const clampedAmount = Math.max(0, Math.min(100, amount));
    const nextHealth = Math.max(0, Math.min(100, current - clampedAmount));
    this.state.buildings.buildingHealth[buildingId] = nextHealth;

    // Auto-queue repair ticket if <= 80% and not already queued
    if (nextHealth <= 80) {
      this.ensureBuildingRepairTicket(buildingId, nextHealth);
    }

    return nextHealth;
  }

  public repairBuildingInstant(buildingId: string): void {
    this.state.buildings.buildingHealth[buildingId] = 100;
    // Remove from queue if present
    this.state.buildings.repairQueue = this.state.buildings.repairQueue.filter(t => t.buildingId !== buildingId);
    if (this.state.buildings.repairTeam.activeTicketId) {
      const activeTicket = this.state.buildings.repairQueue.find(t => t.ticketId === this.state.buildings.repairTeam.activeTicketId);
      if (!activeTicket || activeTicket.buildingId === buildingId) {
        this.state.buildings.repairTeam.activeTicketId = null;
        this.state.buildings.repairTeam.status = 'idle';
      }
    }
  }

  private ensureBuildingRepairTicket(buildingId: string, currentHealth: number): void {
    const existing = this.state.buildings.repairQueue.find(
      t => t.buildingId === buildingId && (t.status === 'queued' || t.status === 'in_progress')
    );
    if (!existing) {
      const ticket: BuildingRepairTicket = {
        ticketId: `rep-${this.state.timestamp}-${buildingId}`,
        buildingId,
        queuedAtTimestamp: this.state.timestamp,
        healthWhenQueued: currentHealth,
        targetHealth: 100,
        status: 'queued'
      };
      this.state.buildings.repairQueue.push(ticket);
    }
  }

  private tickBuildingsAndRepairs(deltaSeconds: number): void {
    const team = this.state.buildings.repairTeam;

    // 1. If idle, pick next queued ticket (sequential execution)
    if (!team.activeTicketId) {
      const nextTicket = this.state.buildings.repairQueue.find(t => t.status === 'queued');
      if (nextTicket) {
        nextTicket.status = 'in_progress';
        team.activeTicketId = nextTicket.ticketId;
        team.workProgressSeconds = 0;
        // 15 seconds per 10% damage
        const damage = Math.max(1, 100 - (this.state.buildings.buildingHealth[nextTicket.buildingId] ?? 80));
        team.requiredSeconds = Math.max(5, (damage / 10) * 15);
        team.status = 'repairing';
      }
    }

    // 2. Work on active ticket
    if (team.activeTicketId && team.status === 'repairing' && this.repairWorkersReady) {
      const ticket = this.state.buildings.repairQueue.find(t => t.ticketId === team.activeTicketId);
      if (ticket) {
        team.workProgressSeconds += deltaSeconds;
        const progressFraction = Math.min(1.0, team.workProgressSeconds / team.requiredSeconds);
        const healthRestored = (100 - ticket.healthWhenQueued) * progressFraction;
        this.state.buildings.buildingHealth[ticket.buildingId] = Math.min(100, Math.round(ticket.healthWhenQueued + healthRestored));

        if (team.workProgressSeconds >= team.requiredSeconds) {
          // Completed
          this.state.buildings.buildingHealth[ticket.buildingId] = 100;
          ticket.status = 'completed';
          this.state.buildings.repairQueue = this.state.buildings.repairQueue.filter(t => t.ticketId !== ticket.ticketId);
          team.activeTicketId = null;
          team.workProgressSeconds = 0;
          team.requiredSeconds = 0;
          team.status = 'idle';

          // Seamless pickup of next queued ticket
          const nextQueued = this.state.buildings.repairQueue.find(t => t.status === 'queued');
          if (nextQueued) {
            nextQueued.status = 'in_progress';
            team.activeTicketId = nextQueued.ticketId;
            team.workProgressSeconds = 0;
            const damage = Math.max(1, 100 - (this.state.buildings.buildingHealth[nextQueued.buildingId] ?? 80));
            team.requiredSeconds = Math.max(5, (damage / 10) * 15);
            team.status = 'repairing';
          }
        }
      } else {
        team.activeTicketId = null;
        team.status = 'idle';
      }
    }
  }

  // --- Subsystem 4: Cleanliness, Corpse Cleanup & Dishes ---

  public addDirtyDishes(amount: number): number {
    this.state.cleanliness.dirtyDishesCount = Math.max(0, this.state.cleanliness.dirtyDishesCount + amount);
    this.recalculateCleanliness();
    return this.state.cleanliness.dirtyDishesCount;
  }

  public cleanDishes(amount: number): number {
    this.state.cleanliness.dirtyDishesCount = Math.max(0, this.state.cleanliness.dirtyDishesCount - amount);
    this.recalculateCleanliness();
    return this.state.cleanliness.dirtyDishesCount;
  }

  public registerCorpse(location: { x: number; y: number; z: number }): string {
    const queue = this.state.cleanliness.corpseQueue;
    let sequence = 0;
    let ticketId: string;
    do {
      ticketId = `corpse-${this.state.timestamp}-${sequence++}`;
    } while (queue.some(ticket => ticket.ticketId === ticketId));
    const ticket: CorpseCleanupTicket = {
      ticketId,
      corpseId: ticketId,
      location: { ...location },
      queuedAtTimestamp: this.state.timestamp,
      status: 'pending'
    };
    queue.push(ticket);
    this.state.cleanliness.corpseCount++;
    this.recalculateCleanliness();
    return ticketId;
  }

  private recalculateCleanliness(): void {
    const corpsePenalty = this.state.cleanliness.corpseCount * 15;
    const dishesPenalty = Math.floor(this.state.cleanliness.dirtyDishesCount * 0.8);
    const raw = 100 - corpsePenalty - dishesPenalty - (this.state.cleanliness.mountWasteCount ?? 0) * 3;
    const cleanliness = Math.max(0, Math.min(100, raw));
    this.state.cleanliness.townCleanliness = cleanliness;

    // Vermin spawn if cleanliness < 60%
    if (cleanliness < 60) {
      this.state.cleanliness.verminCount = Math.min(30, Math.ceil((60 - cleanliness) / 3));
    } else {
      this.state.cleanliness.verminCount = 0;
    }
  }

  public setMountWasteCount(count: number): void {
    this.state.cleanliness.mountWasteCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    this.recalculateCleanliness();
  }

  private tickCleanlinessAndCorpseCleanup(deltaSeconds: number): void {
    const cleanliness = this.state.cleanliness;
    const { undertaker, corpseQueue } = cleanliness;
    let time = deltaSeconds;
    while (time > 0) {
      const activeIndex = undertaker.activeTicketId
        ? corpseQueue.findIndex(ticket => ticket.ticketId === undertaker.activeTicketId && ticket.status === 'in_transit')
        : -1;
      const index = activeIndex >= 0 ? activeIndex : corpseQueue.findIndex(ticket => ticket.status === 'pending');
      const ticket = corpseQueue[index];
      if (!ticket) {
        undertaker.activeTicketId = null;
        undertaker.status = 'idle';
        delete undertaker.haulingRemainingSeconds;
        return;
      }

      // Older saves have no partial hauling timer. Resume their active job with a full interval.
      const remaining = activeIndex >= 0 ? undertaker.haulingRemainingSeconds ?? 12 : 12;
      if (time < remaining) {
        ticket.status = 'in_transit';
        undertaker.activeTicketId = ticket.ticketId;
        undertaker.status = 'hauling';
        undertaker.haulingRemainingSeconds = remaining - time;
        return;
      }
      time -= remaining;
      corpseQueue.splice(index, 1);
      cleanliness.corpseCount = Math.max(0, cleanliness.corpseCount - 1);
      undertaker.activeTicketId = null;
      undertaker.status = 'idle';
      delete undertaker.haulingRemainingSeconds;
      this.recalculateCleanliness();
    }
  }

  // --- Subsystem 5: Trade Logistics & Shop Pricing ---

  private tickTradeAndLogistics(deltaSeconds: number): void {
    const wagon = this.state.trade.deliveryWagon;
    const train = this.state.trade.trainDelivery;

    // Wagon delivery loop: 180s (3 minutes)
    wagon.nextDeliverySeconds -= deltaSeconds;
    if (wagon.nextDeliverySeconds <= 0) {
      wagon.status = deliveryTransition(wagon.status, this.wagonDrivable);
      wagon.nextDeliverySeconds = DEFAULT_TOWN_SIMULATION_STATE.trade.deliveryWagon.nextDeliverySeconds;
    }

    // Train delivery loop: 600s (10 minutes) with 45s unloading
    if (train.status === 'waiting') {
      train.nextTrainSeconds -= deltaSeconds;
      if (train.nextTrainSeconds <= 0) {
        train.status = 'unloading_station';
        train.unloadingRemainingSeconds = train.unloadingDurationSeconds;
      }
    } else if (train.status === 'unloading_station') {
      train.unloadingRemainingSeconds -= deltaSeconds;
      if (train.unloadingRemainingSeconds <= 0) {
        train.status = 'departed';
        train.nextTrainSeconds = 600;
        // Train arrival/departure brings new visitors or rotates passengers
        this.state.social.trainPassengersQueue = (this.state.social.trainPassengersQueue + 2) % 10;
      }
    } else if (train.status === 'departed') {
      train.status = 'waiting';
    }

    this.recalculatePrices();
  }

  public dispatchWagon(): boolean {
    const wagon = this.state.trade.deliveryWagon;
    if (!this.wagonDrivable || wagon.status !== 'idle') return false;
    wagon.status = 'en_route';
    wagon.nextDeliverySeconds = DEFAULT_TOWN_SIMULATION_STATE.trade.deliveryWagon.nextDeliverySeconds;
    return true;
  }

  private recalculatePrices(): void {
    const protection = this.state.police.protectionLevel; // 0 - 100
    // High protection (100) -> regular goods 1.0x, contraband 2.5x
    // Zero protection (0) -> regular goods 2.2x, contraband 0.75x
    const reg = 1.0 + (100 - protection) * 0.012;
    const con = 2.5 - (100 - protection) * 0.0175;

    this.state.trade.prices = {
      regularGoodsMultiplier: Number(reg.toFixed(2)),
      contrabandMultiplier: Number(con.toFixed(2))
    };
  }

  // --- Subsystem 6: Social & Shootout Mechanics ---

  public spawnDrunkNpc(): void {
    this.state.social.drunkCount++;
    this.tickSocialAndChaos(0.1);
  }

  public removeDrunkNpc(): void {
    if (this.state.social.drunkCount > 0) {
      this.state.social.drunkCount--;
      this.tickSocialAndChaos(0.1);
    }
  }

  public spawnAggressiveNpc(): void {
    this.state.social.aggressiveCount++;
    this.tickSocialAndChaos(0.1);
  }

  public removeAggressiveNpc(): void {
    if (this.state.social.aggressiveCount > 0) {
      this.state.social.aggressiveCount--;
      this.tickSocialAndChaos(0.1);
    }
  }

  /**
   * Resolves a brawl or shootout. Randomness decides victory/death.
   */
  public simulateShootout(options: { officerAdvantage?: boolean } = {}): ShootoutResult {
    const activeOfficers = this.state.police.officers.filter(o => o.status === 'active');
    const hasOfficers = activeOfficers.length > 0;
    const hasAggressiveNpcs = this.state.social.aggressiveCount > 0;

    const officerAdvantage = options.officerAdvantage ?? true;
    const officerWinChance = officerAdvantage ? 0.65 : 0.40;
    const roll = Math.random();

    if (hasOfficers && (!hasAggressiveNpcs || roll < officerWinChance)) {
      // Police wins: an outlaw/aggressive NPC is neutralized
      if (hasAggressiveNpcs) {
        this.state.social.aggressiveCount--;
      }
      // Intimidation effect: social harmony rises (+10)
      this.state.social.socialHarmony = Math.min(100, this.state.social.socialHarmony + 10);
      // Leaves corpse to clean up
      this.registerCorpse({ x: -25, y: 0, z: 10 });

      return {
        winner: 'police',
        npcCasualtyId: `outlaw-${Date.now()}`,
        message: 'Deputies neutralisierten den Angreifer. Die Stadt ist eingeschüchtert (+Sozialverhalten).'
      };
    } else if (hasOfficers) {
      // Outlaw wins: an active officer is killed
      const victim = activeOfficers[Math.floor(Math.random() * activeOfficers.length)];
      this.killOfficer(victim.id);
      this.registerCorpse(victim.position);

      return {
        winner: 'outlaw',
        officerCasualtyId: victim.id,
        message: `${victim.name} fiel im Schusswechsel! Die Gewaltbereitschaft eskaliert (+Chaos).`
      };
    } else {
      // No active officers: outlaws run rampant
      this.state.social.aggressiveCount = Math.min(10, this.state.social.aggressiveCount + 1);
      this.recalculateChaos();
      return {
        winner: 'outlaw',
        message: 'Keine Deputies vor Ort! Unruhen breiten sich ungehindert aus.'
      };
    }
  }
}
