import { statfs } from 'node:fs/promises';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';

export const TARGET_TICK_HZ = 20;
export const TARGET_TICK_MS = 1000 / TARGET_TICK_HZ;
const MAX_TICK_SAMPLES = 200;

export interface RoomTickDrift {
  min: number;
  avg: number;
  max: number;
  p95: number;
}

export interface RoomTelemetrySnapshot {
  roomId: string;
  roomName: string;
  clients: number;
  targetHz: number | null;
  tickRateHz: number | null;
  driftMs: RoomTickDrift | null;
}

export interface SingleplayerSessionSnapshot {
  sessionId: string;
  displayName: string;
  saveId: string | null;
  state: 'loading' | 'playing' | 'paused';
  startedAt: string;
  lastSeenAt: string;
}

export interface DiskTelemetrySnapshot {
  status: 'ok' | 'unreachable';
  path: string;
  totalBytes: number | null;
  usedBytes: number | null;
  freeBytes: number | null;
  usedPercent: number | null;
}

export interface ServerMetricsSnapshot {
  sampledAt: string;
  targetTickHz: number;
  targetTickMs: number;
  uptimeSeconds: number;
  rssBytes: number;
  cpuPercent: number | null;
  process: {
    uptimeSeconds: number;
    nodeVersion: string;
    cpuUserPercent: number | null;
    cpuSystemPercent: number | null;
    cpuTotalPercent: number | null;
    heapUsedBytes: number;
    heapTotalBytes: number;
    rssBytes: number;
    externalBytes: number;
    eventLoopLagMs: { mean: number; p95: number; max: number } | null;
  };
  rooms: RoomTelemetrySnapshot[];
  singleplayer: SingleplayerSessionSnapshot[];
  host: {
    disk: DiskTelemetrySnapshot | null;
    ramBytes: null;
    containers: {
      server: null;
      client: null;
      caddy: null;
      dashboard: null;
    };
  };
  network: {
    ws: {
      openConnections: number;
      disconnects: number;
      reconnects: number;
    };
    http: {
      totalRequests: number;
      status4xx: number;
      status5xx: number;
      status429: number;
      rate4xxPercent: number | null;
      rate5xxPercent: number | null;
    };
  };
}

interface TrackedRoom {
  roomId: string;
  roomName: string;
  clientCount: () => number;
  targetHz: number | null;
  samples: number[];
  cursor: number;
}

export class ServerTelemetry {
  private readonly rooms = new Map<string, TrackedRoom>();
  private readonly singleplayer = new Map<string, { sessionId: string; displayName: string; saveId: string | null; state: 'loading' | 'playing' | 'paused'; startedAtMs: number; lastSeenAtMs: number }>();
  private readonly loopDelay: IntervalHistogram;
  private previousCpu = process.cpuUsage();
  private previousTime = process.hrtime.bigint();
  private wsOpenConnections = 0;
  private wsDisconnects = 0;
  private wsReconnects = 0;
  private httpTotal = 0;
  private http4xx = 0;
  private http5xx = 0;
  private http429 = 0;

  constructor() {
    this.loopDelay = monitorEventLoopDelay({ resolution: 20 });
    this.loopDelay.enable();
  }

  registerRoom(roomId: string | undefined, roomName: string, clientCount: () => number, targetHz: number | null): void {
    if (!roomId) return;
    this.rooms.set(roomId, {
      roomId,
      roomName,
      clientCount,
      targetHz,
      samples: [],
      cursor: 0,
    });
  }

  unregisterRoom(roomId: string | undefined): void {
    if (!roomId) return;
    this.rooms.delete(roomId);
  }

  recordRoomTick(roomId: string | undefined, deltaMs: number): void {
    if (!roomId || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const room = this.rooms.get(roomId);
    if (!room || room.targetHz === null) return;
    if (room.samples.length < MAX_TICK_SAMPLES) {
      room.samples.push(deltaMs);
    } else {
      room.samples[room.cursor] = deltaMs;
      room.cursor = (room.cursor + 1) % MAX_TICK_SAMPLES;
    }
  }

  recordWsOpen(): void {
    this.wsOpenConnections += 1;
  }

  recordWsClose(): void {
    if (this.wsOpenConnections > 0) this.wsOpenConnections -= 1;
    this.wsDisconnects += 1;
  }

  recordWsReconnect(): void {
    this.wsReconnects += 1;
  }

  recordHttpResponse(statusCode: number): void {
    if (!Number.isInteger(statusCode)) return;
    this.httpTotal += 1;
    if (statusCode >= 400 && statusCode < 500) this.http4xx += 1;
    else if (statusCode >= 500 && statusCode < 600) this.http5xx += 1;
    if (statusCode === 429) this.http429 += 1;
  }

  recordSingleplayerHeartbeat(input: { sessionId: string; displayName?: string; saveId?: string | null; state?: 'loading' | 'playing' | 'paused' }): void {
    const now = Date.now();
    this.pruneSingleplayer(now);
    const existing = this.singleplayer.get(input.sessionId);
    const cleanName = (input.displayName ?? '').trim().slice(0, 64) || 'Gast';
    const state = input.state === 'loading' || input.state === 'paused' ? input.state : 'playing';
    this.singleplayer.set(input.sessionId, {
      sessionId: input.sessionId,
      displayName: existing?.displayName && cleanName === 'Gast' ? existing.displayName : cleanName,
      saveId: input.saveId ?? existing?.saveId ?? null,
      state,
      startedAtMs: existing?.startedAtMs ?? now,
      lastSeenAtMs: now,
    });
  }

  removeSingleplayerSession(sessionId: string): void {
    this.singleplayer.delete(sessionId);
  }

  singleplayerSessions(): SingleplayerSessionSnapshot[] {
    const now = Date.now();
    this.pruneSingleplayer(now);
    return Array.from(this.singleplayer.values()).map(s => ({
      sessionId: s.sessionId,
      displayName: s.displayName,
      saveId: s.saveId,
      state: s.state,
      startedAt: new Date(s.startedAtMs).toISOString(),
      lastSeenAt: new Date(s.lastSeenAtMs).toISOString(),
    }));
  }

  private pruneSingleplayer(nowMs: number): void {
    for (const [id, entry] of this.singleplayer.entries()) {
      if (nowMs - entry.lastSeenAtMs > 45_000) this.singleplayer.delete(id);
    }
  }

  async snapshot(pgliteDataDir?: string): Promise<ServerMetricsSnapshot> {
    const now = process.hrtime.bigint();
    const cpu = process.cpuUsage();
    const elapsedUs = Number(now - this.previousTime) / 1000;
    const cpuUserPercent = elapsedUs > 0 ? ((cpu.user - this.previousCpu.user) / elapsedUs) * 100 : null;
    const cpuSystemPercent = elapsedUs > 0 ? ((cpu.system - this.previousCpu.system) / elapsedUs) * 100 : null;
    const cpuTotalPercent = cpuUserPercent !== null && cpuSystemPercent !== null
      ? cpuUserPercent + cpuSystemPercent
      : null;
    this.previousTime = now;
    this.previousCpu = cpu;

    const mem = process.memoryUsage();
    const uptimeSeconds = process.uptime();
    const eventLoopLagMs = this.loopDelay.count > 0 && Number.isFinite(this.loopDelay.mean)
      ? {
          mean: this.loopDelay.mean / 1e6,
          p95: this.loopDelay.percentile(95) / 1e6,
          max: this.loopDelay.max / 1e6,
        }
      : null;

    const rooms: RoomTelemetrySnapshot[] = [];
    for (const room of this.rooms.values()) {
      const clients = safeClientCount(room.clientCount);
      if (room.targetHz === null || room.samples.length === 0) {
        rooms.push({
          roomId: room.roomId,
          roomName: room.roomName,
          clients,
          targetHz: room.targetHz,
          tickRateHz: null,
          driftMs: null,
        });
        continue;
      }
      let sum = 0;
      const drifts: number[] = [];
      for (const delta of room.samples) {
        sum += delta;
        drifts.push(Math.abs(delta - TARGET_TICK_MS));
      }
      const avgDelta = sum / room.samples.length;
      drifts.sort((a, b) => a - b);
      const driftSum = drifts.reduce((total, value) => total + value, 0);
      const p95Index = Math.min(drifts.length - 1, Math.floor((drifts.length - 1) * 0.95));
      rooms.push({
        roomId: room.roomId,
        roomName: room.roomName,
        clients,
        targetHz: room.targetHz,
        tickRateHz: avgDelta > 0 ? 1000 / avgDelta : null,
        driftMs: {
          min: drifts[0],
          avg: driftSum / drifts.length,
          max: drifts[drifts.length - 1],
          p95: drifts[p95Index],
        },
      });
    }

    const disk = await readDiskUsage(pgliteDataDir);

    return {
      sampledAt: new Date().toISOString(),
      targetTickHz: TARGET_TICK_HZ,
      targetTickMs: TARGET_TICK_MS,
      uptimeSeconds,
      rssBytes: mem.rss,
      cpuPercent: cpuTotalPercent,
      process: {
        uptimeSeconds,
        nodeVersion: process.version,
        cpuUserPercent,
        cpuSystemPercent,
        cpuTotalPercent,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        rssBytes: mem.rss,
        externalBytes: mem.external,
        eventLoopLagMs,
      },
      rooms,
      singleplayer: this.singleplayerSessions(),
      host: {
        disk,
        ramBytes: null,
        containers: {
          server: null,
          client: null,
          caddy: null,
          dashboard: null,
        },
      },
      network: {
        ws: {
          openConnections: this.wsOpenConnections,
          disconnects: this.wsDisconnects,
          reconnects: this.wsReconnects,
        },
        http: {
          totalRequests: this.httpTotal,
          status4xx: this.http4xx,
          status5xx: this.http5xx,
          status429: this.http429,
          rate4xxPercent: this.httpTotal > 0 ? (this.http4xx / this.httpTotal) * 100 : null,
          rate5xxPercent: this.httpTotal > 0 ? (this.http5xx / this.httpTotal) * 100 : null,
        },
      },
    };
  }

  close(): void {
    this.loopDelay.disable();
  }
}

function safeClientCount(reader: () => number): number {
  try {
    const count = reader();
    return Number.isFinite(count) && count >= 0 ? count : 0;
  } catch {
    return 0;
  }
}

async function readDiskUsage(pgliteDataDir?: string): Promise<DiskTelemetrySnapshot | null> {
  const target = pgliteDataDir?.trim();
  if (!target || process.env.DATABASE_URL === 'memory') return null;
  try {
    const stats = await statfs(target);
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    const usedBytes = Math.max(0, (Number(stats.blocks) - Number(stats.bfree)) * Number(stats.bsize));
    const usedPercent = totalBytes > 0 ? (usedBytes / totalBytes) * 100 : null;
    return {
      status: 'ok',
      path: target,
      totalBytes,
      usedBytes,
      freeBytes,
      usedPercent,
    };
  } catch {
    return {
      status: 'unreachable',
      path: target,
      totalBytes: null,
      usedBytes: null,
      freeBytes: null,
      usedPercent: null,
    };
  }
}

export const serverTelemetry = new ServerTelemetry();
