import { monitorEventLoopDelay, performance, type IntervalHistogram } from 'node:perf_hooks';
import { matchMaker } from 'colyseus';
import type { LiveOpsRoomMetric } from '@rdo-rpg/shared';

export interface RegisteredRoomDefinition {
  roomName: string;
  label: string;
  maxClients: number;
}

export const REGISTERED_SERVER_ROOMS: readonly RegisteredRoomDefinition[] = [
  { roomName: 'world_room', label: 'Valentine Town Exterior', maxClients: 64 },
  { roomName: 'valentine_source', label: 'Valentine Source Boundary', maxClients: 64 },
  { roomName: 'private_session', label: 'Private Homestead Session', maxClients: 8 },
  { roomName: 'discord_valentine', label: 'Discord Activity Session', maxClients: 8 },
  { roomName: 'horse_race', label: 'Valentine Circuit Horse Race', maxClients: 4 },
  { roomName: 'quake_valentine', label: 'Quake Valentine Arena', maxClients: 8 },
];

export interface RawColyseusRoomListing {
  roomId: string;
  name: string;
  clients: number;
  maxClients: number;
  locked?: boolean;
  private?: boolean;
  createdAt?: string | Date;
}

export interface LiveOpsTelemetryOptions {
  targetTickRateHz?: number;
  sampleWindowSize?: number;
  queryRooms?: () => Promise<RawColyseusRoomListing[]>;
  getLocalCcu?: () => number;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

export class LiveOpsTelemetry {
  private readonly targetTickRateHz: number;
  private readonly targetIntervalMs: number;
  private readonly sampleWindowSize: number;
  private readonly queryRoomsFn: () => Promise<RawColyseusRoomListing[]>;
  private readonly getLocalCcuFn: () => number;

  private histogram: IntervalHistogram | null = null;
  private samplerTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt: number | null = null;
  private recentDeltasMs: number[] = [];

  constructor(options: LiveOpsTelemetryOptions = {}) {
    this.targetTickRateHz = options.targetTickRateHz ?? 20;
    this.targetIntervalMs = 1000 / this.targetTickRateHz;
    this.sampleWindowSize = options.sampleWindowSize ?? 40;
    this.queryRoomsFn = options.queryRooms ?? (async () => {
      try {
        if (!matchMaker.driver) return [];
        const rows = await matchMaker.query({});
        return rows.map(row => ({
          roomId: row.roomId,
          name: row.name,
          clients: Number(row.clients ?? 0),
          maxClients: Number(row.maxClients ?? 0),
          locked: Boolean(row.locked),
          private: Boolean(row.private),
          createdAt: row.createdAt,
        }));
      } catch {
        return [];
      }
    });
    this.getLocalCcuFn = options.getLocalCcu ?? (() => {
      try {
        return Number(matchMaker.stats?.local?.ccu ?? 0);
      } catch {
        return 0;
      }
    });
  }

  public start(): void {
    if (this.samplerTimer) return;
    try {
      this.histogram = monitorEventLoopDelay({ resolution: 20 });
      this.histogram.enable();
    } catch {
      this.histogram = null;
    }
    this.lastTickAt = performance.now();
    this.samplerTimer = setInterval(() => {
      this.recordTickSample(performance.now());
    }, this.targetIntervalMs);
    this.samplerTimer.unref?.();
  }

  public stop(): void {
    if (this.samplerTimer) {
      clearInterval(this.samplerTimer);
      this.samplerTimer = null;
    }
    if (this.histogram) {
      try {
        this.histogram.disable();
      } catch {
        // Ignore cleanup errors during shutdown.
      }
      this.histogram = null;
    }
    this.lastTickAt = null;
  }

  public recordTickSample(nowMs: number): void {
    if (this.lastTickAt !== null) {
      const delta = nowMs - this.lastTickAt;
      if (Number.isFinite(delta) && delta > 0) {
        this.recentDeltasMs.push(delta);
        if (this.recentDeltasMs.length > this.sampleWindowSize) {
          this.recentDeltasMs.shift();
        }
      }
    }
    this.lastTickAt = nowMs;
  }

  public getTickStats(): {
    telemetrySource: 'live' | 'unmeasured';
    targetTickRateHz: number;
    actualTickRateHz: number;
    tickDriftMs: number;
    eventLoopLagMs?: { mean: number; p99: number; max: number };
  } {
    let eventLoopLagMs: { mean: number; p99: number; max: number } | undefined;
    if (this.histogram && this.histogram.count > 0) {
      const toMs = (ns: number) => round1(Math.max(0, ns / 1_000_000));
      eventLoopLagMs = {
        mean: toMs(this.histogram.mean),
        p99: toMs(this.histogram.percentile(99)),
        max: toMs(this.histogram.max),
      };
    }

    if (this.recentDeltasMs.length < 2) {
      return {
        telemetrySource: 'unmeasured',
        targetTickRateHz: this.targetTickRateHz,
        actualTickRateHz: 0,
        tickDriftMs: 0,
        ...(eventLoopLagMs ? { eventLoopLagMs } : {}),
      };
    }

    const avgDelta = this.recentDeltasMs.reduce((sum, d) => sum + d, 0) / this.recentDeltasMs.length;
    const avgAbsDrift = this.recentDeltasMs.reduce((sum, d) => sum + Math.abs(d - this.targetIntervalMs), 0) / this.recentDeltasMs.length;
    const actualTickRateHz = avgDelta > 0 ? round1(Math.min(this.targetTickRateHz * 2, 1000 / avgDelta)) : 0;

    return {
      telemetrySource: 'live',
      targetTickRateHz: this.targetTickRateHz,
      actualTickRateHz,
      tickDriftMs: round1(avgAbsDrift),
      ...(eventLoopLagMs ? { eventLoopLagMs } : {}),
    };
  }

  public getRegisteredRoomBaselines(): LiveOpsRoomMetric[] {
    return REGISTERED_SERVER_ROOMS.map(def => ({
      roomId: def.roomName,
      roomName: def.roomName,
      name: def.label,
      clientsCount: 0,
      maxClients: def.maxClients,
      status: 'ready',
    }));
  }

  public async collectRoomMetrics(): Promise<{ activeRooms: LiveOpsRoomMetric[]; totalConnections: number }> {
    const liveRooms = await this.queryRoomsFn();
    const labelMap = new Map(REGISTERED_SERVER_ROOMS.map(def => [def.roomName, def.label]));
    const activeByType = new Set<string>();
    const rooms: LiveOpsRoomMetric[] = [];
    let liveConnections = 0;

    for (const raw of liveRooms) {
      activeByType.add(raw.name);
      const clientsCount = Math.max(0, Number(raw.clients ?? 0));
      liveConnections += clientsCount;
      rooms.push({
        roomId: raw.roomId,
        roomName: raw.name,
        name: labelMap.get(raw.name) ?? raw.name,
        clientsCount,
        maxClients: Math.max(0, Number(raw.maxClients ?? 0)),
        status: raw.locked ? 'locked' : (clientsCount > 0 ? 'online' : 'ready'),
        private: Boolean(raw.private),
        createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : undefined,
      });
    }

    for (const def of REGISTERED_SERVER_ROOMS) {
      if (!activeByType.has(def.roomName)) {
        rooms.push({
          roomId: def.roomName,
          roomName: def.roomName,
          name: def.label,
          clientsCount: 0,
          maxClients: def.maxClients,
          status: 'ready',
        });
      }
    }

    const totalConnections = Math.max(liveConnections, this.getLocalCcuFn());
    return { activeRooms: rooms, totalConnections };
  }
}
