import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { RequireSession } from '../accounts/AccountHttp';
import { AccountError, type Database } from '../accounts/AccountStore';
import { listValentineAppearanceRooms } from '../rooms/ValentineAppearanceRuntime';
import { serverTelemetry, type ServerTelemetry } from './ServerTelemetry';

export interface AppInsightsSnapshot {
  sampledAt: string;
  roleScope: 'owner' | 'admin' | 'gamemaster';
  i1Rooms: {
    multiplayerRooms: Array<{
      roomId: string;
      roomName: string;
      clients: number;
      maxClients: number | null;
      locked: boolean | null;
      appearanceOccupied: number;
    }>;
    singleplayerCount: number;
    totalAppearanceOccupied: number;
  };
  i2Auth: {
    activeSessions: number;
    recoverySessions: number;
    expiredSessions: number;
    openPendingRegistrations: number;
    stagingInvitesOpen: number;
    stagingInvitesRedeemed: number;
    stagingInvitesRevoked: number;
    activeRedemptions: number;
    rateLimits429: number;
  } | null;
  i3LeasesSaves: {
    activeLeases: number;
    expiredLeases: number;
    totalSaves: number;
    savesByMode: Array<{ mode: string; count: number }>;
    mountWasteActive: number;
    mountWasteRemoved: number;
  } | null;
  i4Economy: {
    singleplayerWallets: number;
    singleplayerCirculation: string;
    singleplayerEntries: number;
    singleplayerEvents: number;
    modeWallets: Array<{ mode: string; wallets: number; circulation: string }>;
    modeEntries: number;
    modeEvents: number;
  } | null;
  i5Moderation: {
    openReports: number;
    resolvedReports: number;
    dismissedReports: number;
    mutedAccounts: number;
    chatRateLimitsHit: number;
    reports: Array<{
      id: string;
      roomId: string;
      reporterUsername: string;
      targetUsername: string;
      reason: string;
      details: string | null;
      status: 'open' | 'resolved' | 'dismissed';
      createdAt: string;
    }>;
  };
  i6Minigames: {
    catalogCount: number | null;
    activeHorseRaceRooms: number;
    activeQuakeRooms: number;
    matches: {
      horse_race: { started: number; completed: number; retired: number };
      quake_valentine: { started: number; completed: number; retired: number };
    };
  } | null;
  i7CreatorAds: {
    pendingEditorApplications: number;
    activeDraftLeases: number;
    assetsByStatus: Array<{ status: string; count: number }>;
    worldLayoutDiffs: number;
    logicSnapshots: number;
    ads: {
      totalCampaigns: number;
      activeCampaigns: number;
      impressions: number;
      clicks: number;
      budgetTotal: string;
      budgetSpent: string;
    } | null;
  } | null;
}

export interface MatchmakerRoomDetail {
  roomId: string;
  name: string;
  clients: number;
  maxClients: number | null;
  locked: boolean | null;
}

export interface AppInsightsDependencies {
  db: Database;
  telemetry?: ServerTelemetry;
  repoRoot?: string;
  matchMakerRooms?: () => Promise<MatchmakerRoomDetail[]>;
}

async function readMinigameCatalogCount(repoRoot: string): Promise<number | null> {
  try {
    const raw = await readFile(resolve(repoRoot, 'apps/client/src/minigames/registry.json'), 'utf8');
    const parsed = JSON.parse(raw) as { games?: unknown[] };
    return Array.isArray(parsed.games) ? parsed.games.length : null;
  } catch {
    return null;
  }
}

export async function readAppInsights(deps: AppInsightsDependencies): Promise<AppInsightsSnapshot> {
  const telemetry = deps.telemetry ?? serverTelemetry;
  const repoRoot = deps.repoRoot ?? resolve(__dirname, '../../../..');

  const [
    metrics,
    mmRooms,
    appearanceRooms,
    catalogCount,
    authRes,
    regRes,
    inviteRes,
    redemptionRes,
    leaseRes,
    saveRes,
    wasteRes,
    spWalletRes,
    spEntryRes,
    spEventRes,
    mpWalletRes,
    mpEntryRes,
    mpEventRes,
    modCountsRes,
    modListRes,
    mutedRes,
    editorAppRes,
    draftLeaseRes,
    assetRes,
    diffRes,
    logicRes,
    adsRes,
  ] = await Promise.all([
    telemetry.snapshot(),
    deps.matchMakerRooms ? deps.matchMakerRooms().catch(() => [] as MatchmakerRoomDetail[]) : Promise.resolve([] as MatchmakerRoomDetail[]),
    Promise.resolve(listValentineAppearanceRooms()),
    readMinigameCatalogCount(repoRoot),
    deps.db.query(`
      select
        count(*) filter (where expires_at > now() and absolute_expires_at > now())::int as active_sessions,
        count(*) filter (where recovery and expires_at > now() and absolute_expires_at > now())::int as recovery_sessions,
        count(*) filter (where expires_at <= now() or absolute_expires_at <= now())::int as expired_sessions
      from public.app_sessions
    `),
    deps.db.query(`select count(*)::int as open_pending from public.pending_registrations where expires_at > now()`),
    deps.db.query(`
      select
        count(*) filter (where revoked_at is null and redeemed_at is null and expires_at > now())::int as open_invites,
        count(*) filter (where revoked_at is null and redeemed_at is not null)::int as redeemed_invites,
        count(*) filter (where revoked_at is not null)::int as revoked_invites
      from public.staging_invites
    `),
    deps.db.query(`select count(*)::int as active_redemptions from public.staging_invite_redemptions where expires_at > now()`),
    deps.db.query(`
      select
        count(*) filter (where expires_at > now())::int as active_leases,
        count(*) filter (where expires_at <= now())::int as expired_leases
      from public.gameplay_leases
    `),
    deps.db.query(`select mode, count(*)::int as cnt from public.game_saves group by mode order by mode`),
    deps.db.query(`
      select
        count(*) filter (where removed_at is null)::int as active_waste,
        count(*) filter (where removed_at is not null)::int as removed_waste
      from public.mount_waste
    `),
    deps.db.query(`select count(*)::int as wallets, coalesce(sum(balance), 0)::bigint::text as circulation from public.coin_accounts`),
    deps.db.query(`select count(*)::int as cnt from public.coin_entries`),
    deps.db.query(`select count(*)::int as cnt from public.account_events`),
    deps.db.query(`select mode, count(*)::int as wallets, coalesce(sum(balance), 0)::bigint::text as circulation from public.mode_coin_accounts group by mode order by mode`),
    deps.db.query(`select count(*)::int as cnt from public.mode_coin_entries`),
    deps.db.query(`select count(*)::int as cnt from public.mode_account_events`),
    deps.db.query(`
      select
        count(*) filter (where status = 'open')::int as open_reports,
        count(*) filter (where status = 'resolved')::int as resolved_reports,
        count(*) filter (where status = 'dismissed')::int as dismissed_reports
      from public.moderation_reports
    `),
    deps.db.query(`
      select id, room_id, reporter_username, target_username, reason, details, status, created_at
      from public.moderation_reports
      order by created_at desc
      limit 30
    `),
    deps.db.query(`select count(*)::int as cnt from public.player_profiles where is_muted = true`),
    deps.db.query(`select count(*)::int as cnt from public.editor_applications where status = 'pending'`),
    deps.db.query(`select count(*)::int as cnt from public.editor_draft_leases where expires_at > now()`),
    deps.db.query(`select status, count(*)::int as cnt from public.admin_assets group by status order by status`),
    deps.db.query(`select count(*)::int as cnt from public.world_layout_diffs`),
    deps.db.query(`select count(*)::int as cnt from public.logic_snapshots`),
    deps.db.query(`
      select
        count(*)::int as total_campaigns,
        count(*) filter (where status = 'active')::int as active_campaigns,
        coalesce(sum(impressions_count), 0)::bigint as impressions,
        coalesce(sum(clicks_count), 0)::bigint as clicks,
        coalesce(sum(budget_total), 0)::numeric(12,2)::text as budget_total,
        coalesce(sum(budget_spent), 0)::numeric(12,2)::text as budget_spent
      from public.ad_campaigns
    `),
  ]);

  const appearanceByRoom = new Map(appearanceRooms.map((item) => [item.roomId, item.occupancy.length]));
  const mmByRoom = new Map(mmRooms.map((item) => [item.roomId, item]));
  const seenRoomIds = new Set<string>();
  const multiplayerRooms: AppInsightsSnapshot['i1Rooms']['multiplayerRooms'] = [];

  for (const r of metrics.rooms) {
    seenRoomIds.add(r.roomId);
    const mm = mmByRoom.get(r.roomId);
    multiplayerRooms.push({
      roomId: r.roomId,
      roomName: r.roomName,
      clients: mm?.clients ?? r.clients,
      maxClients: mm?.maxClients ?? null,
      locked: mm?.locked ?? null,
      appearanceOccupied: appearanceByRoom.get(r.roomId) ?? 0,
    });
  }
  for (const mm of mmRooms) {
    if (seenRoomIds.has(mm.roomId)) continue;
    multiplayerRooms.push({
      roomId: mm.roomId,
      roomName: mm.name,
      clients: mm.clients,
      maxClients: mm.maxClients,
      locked: mm.locked,
      appearanceOccupied: appearanceByRoom.get(mm.roomId) ?? 0,
    });
  }

  const totalAppearanceOccupied = appearanceRooms.reduce((sum, r) => sum + r.occupancy.length, 0);
  const modSummary = telemetry.moderationSummary();
  const dbReports = modListRes.rows.map((r) => ({
    id: String(r.id),
    roomId: String(r.room_id),
    reporterUsername: String(r.reporter_username),
    targetUsername: String(r.target_username),
    reason: String(r.reason),
    details: r.details ? String(r.details) : null,
    status: (r.status === 'resolved' || r.status === 'dismissed' ? r.status : 'open') as 'open' | 'resolved' | 'dismissed',
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const savesByMode = saveRes.rows.map((r) => ({ mode: String(r.mode), count: Number(r.cnt ?? 0) }));
  const totalSaves = savesByMode.reduce((sum, row) => sum + row.count, 0);
  const authRow = authRes.rows[0] ?? {};
  const invRow = inviteRes.rows[0] ?? {};
  const leaseRow = leaseRes.rows[0] ?? {};
  const wasteRow = wasteRes.rows[0] ?? {};
  const spWalletRow = spWalletRes.rows[0] ?? {};
  const modCountRow = modCountsRes.rows[0] ?? {};
  const adsRow = adsRes.rows[0] ?? {};

  return {
    sampledAt: new Date().toISOString(),
    roleScope: 'owner',
    i1Rooms: {
      multiplayerRooms,
      singleplayerCount: metrics.singleplayer.length,
      totalAppearanceOccupied,
    },
    i2Auth: {
      activeSessions: Number(authRow.active_sessions ?? 0),
      recoverySessions: Number(authRow.recovery_sessions ?? 0),
      expiredSessions: Number(authRow.expired_sessions ?? 0),
      openPendingRegistrations: Number(regRes.rows[0]?.open_pending ?? 0),
      stagingInvitesOpen: Number(invRow.open_invites ?? 0),
      stagingInvitesRedeemed: Number(invRow.redeemed_invites ?? 0),
      stagingInvitesRevoked: Number(invRow.revoked_invites ?? 0),
      activeRedemptions: Number(redemptionRes.rows[0]?.active_redemptions ?? 0),
      rateLimits429: metrics.network.http.status429,
    },
    i3LeasesSaves: {
      activeLeases: Number(leaseRow.active_leases ?? 0),
      expiredLeases: Number(leaseRow.expired_leases ?? 0),
      totalSaves,
      savesByMode,
      mountWasteActive: Number(wasteRow.active_waste ?? 0),
      mountWasteRemoved: Number(wasteRow.removed_waste ?? 0),
    },
    i4Economy: {
      singleplayerWallets: Number(spWalletRow.wallets ?? 0),
      singleplayerCirculation: String(spWalletRow.circulation ?? '0'),
      singleplayerEntries: Number(spEntryRes.rows[0]?.cnt ?? 0),
      singleplayerEvents: Number(spEventRes.rows[0]?.cnt ?? 0),
      modeWallets: mpWalletRes.rows.map((r) => ({
        mode: String(r.mode),
        wallets: Number(r.wallets ?? 0),
        circulation: String(r.circulation ?? '0'),
      })),
      modeEntries: Number(mpEntryRes.rows[0]?.cnt ?? 0),
      modeEvents: Number(mpEventRes.rows[0]?.cnt ?? 0),
    },
    i5Moderation: {
      openReports: Number(modCountRow.open_reports ?? 0),
      resolvedReports: Number(modCountRow.resolved_reports ?? 0),
      dismissedReports: Number(modCountRow.dismissed_reports ?? 0),
      mutedAccounts: Number(mutedRes.rows[0]?.cnt ?? 0),
      chatRateLimitsHit: modSummary.chatRateLimitsHit,
      reports: dbReports,
    },
    i6Minigames: {
      catalogCount,
      activeHorseRaceRooms: metrics.rooms.filter((r) => r.roomName === 'horse_race').length,
      activeQuakeRooms: metrics.rooms.filter((r) => r.roomName === 'quake_valentine').length,
      matches: telemetry.matchSummary(),
    },
    i7CreatorAds: {
      pendingEditorApplications: Number(editorAppRes.rows[0]?.cnt ?? 0),
      activeDraftLeases: Number(draftLeaseRes.rows[0]?.cnt ?? 0),
      assetsByStatus: assetRes.rows.map((r) => ({ status: String(r.status), count: Number(r.cnt ?? 0) })),
      worldLayoutDiffs: Number(diffRes.rows[0]?.cnt ?? 0),
      logicSnapshots: Number(logicRes.rows[0]?.cnt ?? 0),
      ads: {
        totalCampaigns: Number(adsRow.total_campaigns ?? 0),
        activeCampaigns: Number(adsRow.active_campaigns ?? 0),
        impressions: Number(adsRow.impressions ?? 0),
        clicks: Number(adsRow.clicks ?? 0),
        budgetTotal: String(adsRow.budget_total ?? '0.00'),
        budgetSpent: String(adsRow.budget_spent ?? '0.00'),
      },
    },
  };
}

export function projectAppInsightsForRole(
  snapshot: AppInsightsSnapshot,
  role: 'owner' | 'admin' | 'gamemaster',
): AppInsightsSnapshot {
  if (role === 'owner') return snapshot;
  if (role === 'admin') {
    return {
      ...snapshot,
      roleScope: 'admin',
      i7CreatorAds: snapshot.i7CreatorAds ? { ...snapshot.i7CreatorAds, ads: null } : null,
    };
  }
  return {
    sampledAt: snapshot.sampledAt,
    roleScope: 'gamemaster',
    i1Rooms: snapshot.i1Rooms,
    i2Auth: null,
    i3LeasesSaves: null,
    i4Economy: null,
    i5Moderation: snapshot.i5Moderation,
    i6Minigames: null,
    i7CreatorAds: null,
  };
}

export async function resolveModerationReport(
  db: Database,
  actor: Awaited<ReturnType<RequireSession>>,
  reportId: string,
  nextStatus: 'resolved' | 'dismissed',
): Promise<void> {
  if (!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(reportId)) {
    throw new AccountError('invalid_report_id', 400);
  }
  if (nextStatus !== 'resolved' && nextStatus !== 'dismissed') {
    throw new AccountError('invalid_status', 400);
  }
  await db.transaction(async (tx) => {
    const { rows: actorRows } = await tx.query(
      'select role, is_owner, is_banned from public.player_profiles where account_id=$1 for update',
      [actor.account_id]
    );
    const p = actorRows[0];
    if (!p || p.is_banned || (!p.is_owner && p.role !== 'admin' && p.role !== 'gamemaster')) {
      throw new AccountError('dashboard_forbidden', 403);
    }
    const { rows } = await tx.query(
      `update public.moderation_reports
       set status = $2, resolved_by = $3, resolved_at = now()
       where id = $1 and status = 'open'
       returning id, target_username, reason`,
      [reportId.toLowerCase(), nextStatus, actor.account_id]
    );
    if (!rows.length) throw new AccountError('report_not_found', 404);
    await tx.query(
      `insert into public.admin_audit_logs (actor_id, tool_source, action, after_state)
       values ($1, 'dashboard', $2, $3::jsonb)`,
      [
        actor.account_id,
        `moderation_report:${nextStatus}`,
        JSON.stringify({ reportId: rows[0].id, targetUsername: rows[0].target_username, reason: rows[0].reason }),
      ]
    );
  });
}
