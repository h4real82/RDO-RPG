import fs from 'fs';
import path from 'path';
import { Room, Client, ServerError } from 'colyseus';
import {
  HorseRaceRoomState,
  RaceRiderParticipant,
  TACTICAL_STABLE_RACE,
} from '@rdo-rpg/shared';
import { TacticalRaceAdmission } from './TacticalRaceAdmission';
import { serverTelemetry } from '../admin/ServerTelemetry';
import type { TacticalActivityProjection, TacticalRoundSource } from './TacticalActivityProjection';

export interface HorseRaceOptions {
  totalLaps?: number;
  mode?: 'time-trial' | 'multiplayer';
  skipSimulationInterval?: boolean;
  tacticalRaceGrant?: string;
}

export interface GatePoint {
  index: number;
  x: number;
  y: number;
  z: number;
}

export class HorseRaceRoom extends Room<HorseRaceRoomState> {
  maxClients = 4;
  private gates: GatePoint[] = [];
  private countdownTimer: any = null;
  private scopedRace = false;
  private tacticalParent?: TacticalActivityProjection;
  private tacticalRound?: TacticalRoundSource;

  onCreate(options: HorseRaceOptions) {
    this.autoDispose = true;
    this.setState(new HorseRaceRoomState());

    this.state.totalLaps = options?.totalLaps && options.totalLaps > 0 ? options.totalLaps : 1;
    this.state.phase = 'waiting';
    this.state.countdown = 3;

    // Generate 24 evenly spaced gates from the course points
    let points: { x: number; y: number; z: number }[] = [];
    try {
      const candidates = [
        path.resolve(process.cwd(), 'data/reference/minigames/horse-race/course.json'),
        path.resolve(__dirname, '../../../../data/reference/minigames/horse-race/course.json'),
        path.resolve(__dirname, '../../../data/reference/minigames/horse-race/course.json')
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          const raw = JSON.parse(fs.readFileSync(candidate, 'utf-8'));
          points = raw.points || [];
          if (points.length > 0) break;
        }
      }
    } catch (e) {
      console.warn('[HorseRaceRoom] Could not load course.json, falling back to default route', e);
    }
    if (points.length === 0) {
      points = Array.from({ length: 24 }, (_, i) => ({ x: i * 10, y: 0, z: i * 10 }));
    }
    this.generateGates(points, 24);
    this.state.totalGates = this.gates.length;

    this.registerHandlers();
    serverTelemetry.registerRoom(this.roomId, this.roomName || 'horse_race', () => this.clients.length, null);
    this.scopedRace = typeof options?.tacticalRaceGrant === 'string';
    if (this.scopedRace) return this.setPrivate();
  }

  onAuth(_client: Client, options?: HorseRaceOptions): boolean {
    if (!this.scopedRace && options?.tacticalRaceGrant === undefined) return true;
    if (!this.scopedRace || (this.state.phase !== 'waiting' && this.state.phase !== 'countdown')) {
      throw new ServerError(403, 'TACTICAL_RACE_ADMISSION_REQUIRED');
    }
    const parent = TacticalRaceAdmission.consume(options?.tacticalRaceGrant, this.tacticalParent);
    if (!parent) throw new ServerError(403, 'TACTICAL_RACE_ADMISSION_REQUIRED');
    if (!this.tacticalParent) {
      this.tacticalRound = parent.bind(TACTICAL_STABLE_RACE);
      if (!this.tacticalRound) throw new ServerError(409, 'TACTICAL_RACE_ALREADY_BOUND');
      this.tacticalParent = parent;
    }
    return true;
  }

  private generateGates(points: { x: number; y: number; z: number }[], count: number) {
    if (points.length === 0) {
      this.gates = [];
      return;
    }
    const step = Math.max(1, Math.floor(points.length / count));
    this.gates = [];
    for (let i = 0; i < count; i++) {
      const ptIndex = Math.min(i * step, points.length - 1);
      const pt = points[ptIndex];
      this.gates.push({ index: i, x: pt.x, y: pt.y, z: pt.z });
    }
  }

  onJoin(client: Client, options?: { username?: string }) {
    if (this.state.phase === 'racing' || this.state.phase === 'finished') {
      throw new ServerError(403, 'RACE_ALREADY_STARTED');
    }

    const participant = new RaceRiderParticipant();
    participant.sessionId = client.sessionId;
    participant.id = client.sessionId;
    participant.username = options?.username || `Rider ${this.state.participants.size + 1}`;

    // Grid placement
    const gridIndex = this.state.participants.size;
    const startGate = this.gates[0] || { x: -343.8, y: 114.5, z: -776.1 };
    const laneOffset = (gridIndex % 2 === 0 ? -1.5 : 1.5);
    const rowOffset = -Math.floor(gridIndex / 2) * 2.5;

    participant.x = startGate.x + laneOffset;
    participant.y = startGate.y;
    participant.z = startGate.z + rowOffset;
    participant.heading = 0;
    participant.speed = 0;
    participant.currentGate = 0;
    participant.currentLap = 1;
    participant.penaltySeconds = 0;
    participant.isFinished = false;
    participant.isDisqualified = false;
    participant.isDisconnected = false;
    participant.finishTimeMs = 0;
    participant.rank = 0;

    this.state.participants.set(client.sessionId, participant);
  }

  onLeave(client: Client, consented?: boolean) {
    const participant = this.state.participants.get(client.sessionId);
    if (!participant) return;

    if (this.state.phase === 'waiting') {
      this.state.participants.delete(client.sessionId);
    } else {
      participant.isDisconnected = true;
      this.checkRaceCompletion();
    }
  }

  onDispose() {
    serverTelemetry.unregisterRoom(this.roomId);
    this.tacticalRound?.dispose();
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private registerHandlers() {
    // 1. Host triggers countdown
    this.onMessage('start_race', (client) => {
      try {
        if (!client || !this.state.participants.has(client.sessionId) || this.state.phase !== 'waiting') return;
        this.startCountdown();
      } catch (error) { console.error('Race start failed.', error); }
    });

    // 2. Client updates position
    this.onMessage('update_position', (client, data: { x: number; y: number; z: number; heading: number; speed: number }) => {
      const rider = this.state.participants.get(client.sessionId);
      if (!rider || rider.isFinished || rider.isDisqualified) return;

      // Rule: Prevent movement before countdown finishes
      if (this.state.phase !== 'racing') {
        // Locked at start gate
        return;
      }

      // Check for illegal teleportation (continuous route check)
      const dist = Math.hypot(data.x - rider.x, data.z - rider.z);
      const MAX_STEP_DIST = 15.0; // At max gallop (25 m/s) with 200ms ping, >15m is a teleport/cheat

      if (dist > MAX_STEP_DIST) {
        // Teleport detected! Reject position, apply penalty and recover
        rider.penaltySeconds += 5;
        this.recoverRider(rider, 'Teleportation abgewiesen · +5s Strafe');
        return;
      }

      rider.x = data.x;
      rider.y = data.y;
      rider.z = data.z;
      rider.heading = data.heading;
      rider.speed = Math.min(26.0, Math.max(0, data.speed)); // Speed cap
    });

    // 3. Client claims a gate pass
    this.onMessage('checkpoint_pass', (client, data: { gateIndex: number }) => {
      const rider = this.state.participants.get(client.sessionId);
      if (!rider || rider.isFinished || rider.isDisqualified) return;

      if (this.state.phase !== 'racing') return;

      const expectedGate = rider.currentGate + 1;
      const claimedGate = data.gateIndex;

      // Gate order check: Checkpoint skipping is rejected!
      if (claimedGate !== expectedGate) {
        client.send('race_warning', { reason: 'CHECKPOINT_SKIPPED', message: 'Passage übersprungen oder falsche Reihenfolge.' });
        return;
      }

      // Physical proximity check to the claimed gate
      const targetGate = this.gates[claimedGate % this.gates.length];
      if (targetGate) {
        const distToGate = Math.hypot(rider.x - targetGate.x, rider.z - targetGate.z);
        if (distToGate > 12.0) {
          // Rider is nowhere near this gate!
          client.send('race_warning', { reason: 'GATE_OUT_OF_RANGE', message: 'Zu weit von der Passage entfernt.' });
          return;
        }
      }

      // Valid checkpoint pass
      rider.currentGate = claimedGate;
      rider.currentLap = Math.floor(claimedGate / this.state.totalGates) + 1;

      // Check finish condition
      const requiredTotalGates = this.state.totalGates * this.state.totalLaps;
      if (rider.currentGate >= requiredTotalGates) {
        this.finishRider(rider);
      }
    });

    // 4. Client requests recovery / reset
    this.onMessage('recover', (client) => {
      const rider = this.state.participants.get(client.sessionId);
      if (!rider || rider.isFinished || rider.isDisqualified) return;

      rider.penaltySeconds += 5;
      this.recoverRider(rider, 'Zur letzten Passage zurückgesetzt · +5s');
    });

    // 5. Client retires
    this.onMessage('retire', (client) => {
      const rider = this.state.participants.get(client.sessionId);
      if (!rider) return;

      rider.isDisqualified = true;
      rider.speed = 0;
      this.checkRaceCompletion();
    });
  }

  public startCountdown() {
    this.state.phase = 'countdown';
    this.state.countdown = 3;

    let count = 3;
    this.countdownTimer = setInterval(() => {
      count--;
      this.state.countdown = count;
      if (count <= 0) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
        this.state.phase = 'racing';
        serverTelemetry.recordMatchEvent('horse_race', 'started');
        this.state.raceStartTimeServerMs = Date.now();
        this.tacticalRound?.start(10 * 60_000);
        this.broadcast('race_started', { startTime: this.state.raceStartTimeServerMs });
      }
    }, 1000);
  }

  private recoverRider(rider: RaceRiderParticipant, reason: string) {
    const lastGateIndex = rider.currentGate % this.gates.length;
    const gate = this.gates[lastGateIndex] || { x: -343.8, y: 114.5, z: -776.1 };

    // Place safely off-center (+2.0m lateral) to not block active racing line or starting grid
    rider.x = gate.x + 2.0;
    rider.y = gate.y;
    rider.z = gate.z;
    rider.speed = 0;

    const client = this.clients.find(c => c.sessionId === rider.sessionId);
    client?.send('rider_recovered', {
      x: rider.x,
      y: rider.y,
      z: rider.z,
      penaltySeconds: rider.penaltySeconds,
      reason
    });
  }

  public finishRider(rider: RaceRiderParticipant, forcedFinishTimeMs?: number) {
    if (rider.isFinished) return;

    rider.isFinished = true;
    rider.speed = 0;

    // Authoritative server-measured time (Client time is completely ignored)
    const baseElapsedMs = forcedFinishTimeMs !== undefined
      ? forcedFinishTimeMs
      : Date.now() - this.state.raceStartTimeServerMs;

    rider.finishTimeMs = Math.max(0, baseElapsedMs) + rider.penaltySeconds * 1000;

    this.recalculateRanks();

    const client = this.clients.find(c => c.sessionId === rider.sessionId);
    client?.send('race_finished', {
      finishTimeMs: rider.finishTimeMs,
      rank: rider.rank,
      penaltySeconds: rider.penaltySeconds
    });

    this.checkRaceCompletion();
  }

  public recalculateRanks() {
    // Sort all finished riders by finishTimeMs ascending
    const finishedRiders = Array.from(this.state.participants.values())
      .filter(r => r.isFinished)
      .sort((a, b) => a.finishTimeMs - b.finishTimeMs);

    // Support deterministic ties (Zeitgleichheit)
    let currentRank = 1;
    for (let i = 0; i < finishedRiders.length; i++) {
      if (i > 0 && finishedRiders[i].finishTimeMs === finishedRiders[i - 1].finishTimeMs) {
        // Equal time: share same rank
        finishedRiders[i].rank = finishedRiders[i - 1].rank;
      } else {
        finishedRiders[i].rank = i + 1;
      }
    }
  }

  private checkRaceCompletion() {
    const allDone = Array.from(this.state.participants.values()).every(
      r => r.isFinished || r.isDisqualified || r.isDisconnected
    );

    if (allDone && this.state.participants.size > 0) {
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
      this.state.phase = 'finished';
      serverTelemetry.recordMatchEvent('horse_race', 'completed');
      this.tacticalRound?.finish('unavailable');
      this.broadcast('race_completed', {
        results: Array.from(this.state.participants.values()).map(r => ({
          sessionId: r.sessionId,
          username: r.username,
          rank: r.rank,
          finishTimeMs: r.finishTimeMs,
          isFinished: r.isFinished,
          isDisqualified: r.isDisqualified
        }))
      });
    }
  }
}
