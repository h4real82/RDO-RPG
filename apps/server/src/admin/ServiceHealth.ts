import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import tls from 'node:tls';
import type { Database } from '../accounts/AccountStore';
import { discordActivityAdmission } from '../accounts/DiscordActivityAdmission';
import { serverTelemetry, type ServerTelemetry } from './ServerTelemetry';

export const EXPECTED_ROOM_TYPES = [
  'world_room',
  'valentine_source',
  'private_session',
  'discord_valentine',
  'horse_race',
  'quake_valentine',
] as const;

const AD_PLACEMENTS = [
  'cinema_lantern',
  'billboard_wood',
  'saloon_table',
  'wanted_board',
] as const;

const PROBE_TIMEOUT_MS = 1500;

export interface OriginProbeResult {
  origin: string | null;
  status: 'reachable' | 'unreachable' | 'not_configured';
  httpStatus: number | null;
  tlsDaysRemaining: number | null;
  tlsValidTo: string | null;
}

export interface ServiceHealthSnapshot {
  sampledAt: string;
  roleScope: 'owner' | 'admin';
  overallStatus: 'ok' | 'degraded' | 'error';
  svc1Edge: {
    status: 'reachable' | 'degraded' | 'unreachable' | 'not_configured';
    publicOrigin: OriginProbeResult;
    dashboardOrigin: OriginProbeResult;
    tlsDaysRemaining: number | null;
    stagingGate: {
      status: 'active' | 'unconfigured';
      activeInvites: number | null;
      redeemedInvites: number | null;
      revokedInvites: number | null;
    };
  };
  svc2Matchmaker: {
    status: 'reachable' | 'degraded' | 'unreachable';
    serverHealthStatus: 'reachable' | 'unreachable';
    dashboardAdapterStatus: 'reachable';
    expectedRoomTypes: string[];
    registeredRoomTypes: string[];
    missingRoomTypes: string[];
  };
  svc3Discord: {
    status: 'configured' | 'partial' | 'not_configured';
    oauthConfigured: boolean;
    botConfigured: boolean;
    activityAdmissionReady: boolean;
    activeActivityTickets: number;
    gatewayStatus: 'reachable' | 'unreachable' | 'not_collected';
  };
  svc4Mail: {
    status: 'configured' | 'not_configured';
    emailAuthRequired: boolean;
    sentCount: number;
    failedCount: number;
    lastSentAt: string | null;
    lastErrorAt: string | null;
  };
  svc5Runtime: {
    status: 'ok' | 'mismatch' | 'not_collected';
    manifestPath: string | null;
    runtimeMountPresent: boolean | null;
    totalFiles: number;
    verifiedFiles: number;
    mismatchFiles: number;
    missingFiles: number;
  };
  svc6Ads: {
    status: 'reachable' | 'unconfigured' | 'error';
    totalCampaigns?: number;
    activeCampaigns?: number;
    activePlacements?: string[];
    impressions?: number;
    clicks?: number;
  };
}

export interface ServiceHealthDependencies {
  db: Database;
  telemetry?: ServerTelemetry;
  env?: NodeJS.ProcessEnv;
  repoRoot?: string;
  serverPort?: number;
  registeredRoomTypes?: () => string[];
  activeTicketCount?: () => number;
  probeHttp?: (url: string, timeoutMs: number) => Promise<number | null>;
  probeTls?: (hostname: string, port: number, timeoutMs: number) => Promise<{ validTo: string; daysRemaining: number } | null>;
}

async function defaultProbeHttp(url: string, timeoutMs: number): Promise<number | null> {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.status;
  } catch {
    return null;
  }
}

async function defaultProbeTls(
  hostname: string,
  port: number,
  timeoutMs: number,
): Promise<{ validTo: string; daysRemaining: number } | null> {
  return new Promise((resolvePromise) => {
    let settled = false;
    const finish = (value: { validTo: string; daysRemaining: number } | null) => {
      if (settled) return;
      settled = true;
      resolvePromise(value);
    };
    const socket = tls.connect({
      host: hostname,
      port,
      servername: hostname,
      rejectUnauthorized: false,
    });
    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      finish(null);
    });
    socket.once('secureConnect', () => {
      try {
        const cert = socket.getPeerCertificate();
        if (!cert?.valid_to) {
          socket.end();
          finish(null);
          return;
        }
        const validMs = Date.parse(cert.valid_to);
        if (!Number.isFinite(validMs)) {
          socket.end();
          finish(null);
          return;
        }
        const daysRemaining = Math.floor((validMs - Date.now()) / 86_400_000);
        socket.end();
        finish({ validTo: new Date(validMs).toISOString(), daysRemaining });
      } catch {
        socket.destroy();
        finish(null);
      }
    });
    socket.once('error', () => {
      socket.destroy();
      finish(null);
    });
  });
}

async function probeOrigin(
  rawOrigin: string | undefined,
  healthSuffix: string,
  probeHttp: (url: string, timeoutMs: number) => Promise<number | null>,
  probeTls: (hostname: string, port: number, timeoutMs: number) => Promise<{ validTo: string; daysRemaining: number } | null>,
): Promise<OriginProbeResult> {
  const trimmed = rawOrigin?.trim();
  if (!trimmed) {
    return {
      origin: null,
      status: 'not_configured',
      httpStatus: null,
      tlsDaysRemaining: null,
      tlsValidTo: null,
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      origin: trimmed,
      status: 'unreachable',
      httpStatus: null,
      tlsDaysRemaining: null,
      tlsValidTo: null,
    };
  }

  const probeUrl = new URL(healthSuffix, parsed.origin).href;
  const httpPromise = probeHttp(probeUrl, PROBE_TIMEOUT_MS);
  const tlsPromise = parsed.protocol === 'https:'
    ? probeTls(parsed.hostname, Number(parsed.port || 443), PROBE_TIMEOUT_MS)
    : Promise.resolve(null);

  const [httpStatus, tlsInfo] = await Promise.all([httpPromise, tlsPromise]);
  return {
    origin: parsed.origin,
    status: httpStatus !== null && httpStatus < 500 ? 'reachable' : 'unreachable',
    httpStatus,
    tlsDaysRemaining: tlsInfo?.daysRemaining ?? null,
    tlsValidTo: tlsInfo?.validTo ?? null,
  };
}

async function checkRuntimeIntegrity(repoRoot: string): Promise<ServiceHealthSnapshot['svc5Runtime']> {
  const manifestPath = resolve(repoRoot, 'infra/valentine-runtime.sha256');
  const runtimeDir = resolve(repoRoot, 'data/runtime');
  let runtimeMountPresent = false;
  try {
    await access(runtimeDir);
    runtimeMountPresent = true;
  } catch {
    runtimeMountPresent = false;
  }

  let manifestText: string;
  try {
    manifestText = await readFile(manifestPath, 'utf8');
  } catch {
    return {
      status: 'not_collected',
      manifestPath: null,
      runtimeMountPresent,
      totalFiles: 0,
      verifiedFiles: 0,
      mismatchFiles: 0,
      missingFiles: 0,
    };
  }

  const lines = manifestText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
  if (lines.length === 0) {
    return {
      status: 'not_collected',
      manifestPath,
      runtimeMountPresent,
      totalFiles: 0,
      verifiedFiles: 0,
      mismatchFiles: 0,
      missingFiles: 0,
    };
  }

  let verifiedFiles = 0;
  let mismatchFiles = 0;
  let missingFiles = 0;

  await Promise.all(lines.map(async (line) => {
    const match = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (!match) return;
    const expectedHash = match[1].toLowerCase();
    const relPath = match[2].trim();
    try {
      const data = await readFile(resolve(repoRoot, relPath));
      const actualHash = createHash('sha256').update(data).digest('hex');
      if (actualHash === expectedHash) verifiedFiles += 1;
      else mismatchFiles += 1;
    } catch {
      missingFiles += 1;
    }
  }));

  const totalFiles = verifiedFiles + mismatchFiles + missingFiles;
  const status = totalFiles === 0
    ? 'not_collected'
    : (mismatchFiles > 0 || missingFiles > 0 ? 'mismatch' : 'ok');

  return {
    status,
    manifestPath,
    runtimeMountPresent,
    totalFiles,
    verifiedFiles,
    mismatchFiles,
    missingFiles,
  };
}

export async function readServiceHealth(deps: ServiceHealthDependencies): Promise<ServiceHealthSnapshot> {
  const env = deps.env ?? process.env;
  const telemetry = deps.telemetry ?? serverTelemetry;
  const repoRoot = deps.repoRoot ?? resolve(__dirname, '../../../..');
  const serverPort = deps.serverPort ?? Number(env.PORT || 2567);
  const probeHttp = deps.probeHttp ?? defaultProbeHttp;
  const probeTls = deps.probeTls ?? defaultProbeTls;

  const clientId = (env.DISCORD_CLIENT_ID ?? env.VITE_DISCORD_CLIENT_ID ?? '').trim();
  const oauthConfigured = /^\d{15,22}$/.test(clientId) && Boolean(env.DISCORD_CLIENT_SECRET?.trim());
  const botConfigured = Boolean(env.DISCORD_BOT_TOKEN?.trim());
  const activityAdmissionReady = oauthConfigured && botConfigured;
  const discordAnyConfigured = oauthConfigured || botConfigured;

  const stagingGateConfigured = Boolean(env.RDO_STAGING_INVITE_KEY?.trim() && env.RDO_STAGING_COOKIE_KEY?.trim());
  const mailConfigured = Boolean(env.RDO_MAIL_API_KEY?.trim() && env.RDO_MAIL_FROM?.trim());

  const [
    publicOrigin,
    dashboardOrigin,
    localHealthCode,
    discordGatewayCode,
    runtimeCheck,
    stagingStats,
    adsStats,
  ] = await Promise.all([
    probeOrigin(env.PUBLIC_ORIGIN, '/health', probeHttp, probeTls),
    probeOrigin(env.RDO_DASHBOARD_ORIGIN, '/', probeHttp, probeTls),
    probeHttp(`http://127.0.0.1:${serverPort}/health`, PROBE_TIMEOUT_MS),
    discordAnyConfigured
      ? probeHttp('https://discord.com/api/v10/gateway', PROBE_TIMEOUT_MS)
      : Promise.resolve(null),
    checkRuntimeIntegrity(repoRoot),
    stagingGateConfigured
      ? deps.db.query(`
          select
            count(*) filter (where revoked_at is null and redeemed_at is null and expires_at > now())::int as active_invites,
            count(*) filter (where revoked_at is null and redeemed_at is not null)::int as redeemed_invites,
            count(*) filter (where revoked_at is not null)::int as revoked_invites
          from public.staging_invites
        `).then((r) => r.rows[0] ?? null).catch(() => null)
      : Promise.resolve(null),
    deps.db.query(`
      select
        count(*)::int as total_campaigns,
        count(*) filter (where status = 'active')::int as active_campaigns,
        coalesce(sum(impressions_count), 0)::bigint as impressions,
        coalesce(sum(clicks_count), 0)::bigint as clicks
      from public.ad_campaigns
    `).then(async (summaryRes) => {
      const placementsRes = await deps.db.query(
        `select distinct placement from public.ad_campaigns where status = 'active' order by placement`
      );
      return {
        ok: true as const,
        summary: summaryRes.rows[0] ?? {},
        placements: placementsRes.rows.map((r) => String(r.placement)).filter((p) => (AD_PLACEMENTS as readonly string[]).includes(p)),
      };
    }).catch(() => ({ ok: false as const })),
  ]);

  const tlsCandidates = [publicOrigin.tlsDaysRemaining, dashboardOrigin.tlsDaysRemaining]
    .filter((v): v is number => typeof v === 'number');
  const minTlsDays = tlsCandidates.length > 0 ? Math.min(...tlsCandidates) : null;

  const edgeStatuses = [publicOrigin.status, dashboardOrigin.status].filter((s) => s !== 'not_configured');
  const edgeStatus: ServiceHealthSnapshot['svc1Edge']['status'] = edgeStatuses.length === 0
    ? 'not_configured'
    : edgeStatuses.every((s) => s === 'reachable')
      ? 'reachable'
      : edgeStatuses.some((s) => s === 'reachable')
        ? 'degraded'
        : 'unreachable';

  const registeredRoomTypes = deps.registeredRoomTypes ? deps.registeredRoomTypes() : [...EXPECTED_ROOM_TYPES];
  const registeredSet = new Set(registeredRoomTypes);
  const missingRoomTypes = EXPECTED_ROOM_TYPES.filter((rt) => !registeredSet.has(rt));
  const serverHealthStatus = localHealthCode !== null && localHealthCode < 500 ? 'reachable' : 'unreachable';
  const matchmakerStatus: ServiceHealthSnapshot['svc2Matchmaker']['status'] =
    serverHealthStatus === 'unreachable'
      ? 'unreachable'
      : missingRoomTypes.length > 0
        ? 'degraded'
        : 'reachable';

  const mailStats = telemetry.mailSummary();
  const svc6Ads: ServiceHealthSnapshot['svc6Ads'] = adsStats.ok
    ? {
        status: 'reachable',
        totalCampaigns: Number(adsStats.summary.total_campaigns ?? 0),
        activeCampaigns: Number(adsStats.summary.active_campaigns ?? 0),
        activePlacements: adsStats.placements,
        impressions: Number(adsStats.summary.impressions ?? 0),
        clicks: Number(adsStats.summary.clicks ?? 0),
      }
    : { status: 'error' };

  const hasError = edgeStatus === 'unreachable' || matchmakerStatus === 'unreachable' || svc6Ads.status === 'error';
  const hasDegraded = edgeStatus === 'degraded' || matchmakerStatus === 'degraded' || runtimeCheck.status === 'mismatch';

  return {
    sampledAt: new Date().toISOString(),
    roleScope: 'owner',
    overallStatus: hasError ? 'error' : hasDegraded ? 'degraded' : 'ok',
    svc1Edge: {
      status: edgeStatus,
      publicOrigin,
      dashboardOrigin,
      tlsDaysRemaining: minTlsDays,
      stagingGate: {
        status: stagingGateConfigured ? 'active' : 'unconfigured',
        activeInvites: stagingStats ? Number(stagingStats.active_invites ?? 0) : null,
        redeemedInvites: stagingStats ? Number(stagingStats.redeemed_invites ?? 0) : null,
        revokedInvites: stagingStats ? Number(stagingStats.revoked_invites ?? 0) : null,
      },
    },
    svc2Matchmaker: {
      status: matchmakerStatus,
      serverHealthStatus,
      dashboardAdapterStatus: 'reachable',
      expectedRoomTypes: [...EXPECTED_ROOM_TYPES],
      registeredRoomTypes,
      missingRoomTypes,
    },
    svc3Discord: {
      status: activityAdmissionReady ? 'configured' : discordAnyConfigured ? 'partial' : 'not_configured',
      oauthConfigured,
      botConfigured,
      activityAdmissionReady,
      activeActivityTickets: deps.activeTicketCount
        ? deps.activeTicketCount()
        : discordActivityAdmission.activeTicketCount(),
      gatewayStatus: !discordAnyConfigured
        ? 'not_collected'
        : discordGatewayCode !== null && discordGatewayCode < 500
          ? 'reachable'
          : 'unreachable',
    },
    svc4Mail: {
      status: mailConfigured ? 'configured' : 'not_configured',
      emailAuthRequired: env.RDO_EMAIL_AUTH_REQUIRED === '1',
      sentCount: mailStats.sentCount,
      failedCount: mailStats.failedCount,
      lastSentAt: mailStats.lastSentAt,
      lastErrorAt: mailStats.lastErrorAt,
    },
    svc5Runtime: runtimeCheck,
    svc6Ads,
  };
}

export function projectServiceHealthForRole(
  snapshot: ServiceHealthSnapshot,
  role: 'owner' | 'admin',
): ServiceHealthSnapshot {
  if (role === 'owner') return snapshot;
  return {
    sampledAt: snapshot.sampledAt,
    roleScope: 'admin',
    overallStatus: snapshot.overallStatus,
    svc1Edge: {
      status: snapshot.svc1Edge.status,
      publicOrigin: {
        ...snapshot.svc1Edge.publicOrigin,
        origin: null,
      },
      dashboardOrigin: {
        ...snapshot.svc1Edge.dashboardOrigin,
        origin: null,
      },
      tlsDaysRemaining: snapshot.svc1Edge.tlsDaysRemaining,
      stagingGate: {
        status: snapshot.svc1Edge.stagingGate.status,
        activeInvites: null,
        redeemedInvites: null,
        revokedInvites: null,
      },
    },
    svc2Matchmaker: snapshot.svc2Matchmaker,
    svc3Discord: snapshot.svc3Discord,
    svc4Mail: snapshot.svc4Mail,
    svc5Runtime: {
      ...snapshot.svc5Runtime,
      manifestPath: null,
    },
    svc6Ads: {
      status: snapshot.svc6Ads.status,
    },
  };
}
