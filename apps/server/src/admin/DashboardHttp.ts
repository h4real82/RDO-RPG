import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { AccountRuntimeResult } from '../accounts/AccountRuntime';
import { dashboardRole } from '../accounts/AccountHttp';
import { AccountError } from '../accounts/AccountStore';
import { AdminError, AdminStore } from './AdminStore';
import {
  activatePendingRegistration,
  applyAccountAction,
  deletePendingRegistration,
} from './DashboardActions';
import { serverTelemetry, type ServerTelemetry } from './ServerTelemetry';
import { readDatabaseHealth, runDatabaseHygieneCleanup } from './DatabaseHealth';
import { projectServiceHealthForRole, readServiceHealth } from './ServiceHealth';
import {
  projectAppInsightsForRole,
  readAppInsights,
  resolveModerationReport,
  type MatchmakerRoomDetail,
} from './AppInsights';
import {
  INVITE_PATH,
  issueStagingToken,
  STAGING_ORIGIN,
  stagingKey,
  verifyStagingToken,
} from '../staging/StagingTokens';

const digest = (value: string) => createHash('sha256').update(value).digest();
const uuidRe = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;

type RoomTotals = () => Promise<{ rooms: number; players: number }>;
type RoomControlHandler = (roomId: string, action: 'broadcast' | 'disconnect', message?: string) => Promise<void>;

const PII_KEYS = new Set(['email', 'emailsentto', 'redeemedip', 'user_agent', 'ip']);

function redactAuditPii(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditPii);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (PII_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactAuditPii(v);
      }
    }
    return out;
  }
  return value;
}

export function createDashboardApp(accounts: AccountRuntimeResult, origin: string, key: string,
  roomTotals?: RoomTotals, telemetry: ServerTelemetry = serverTelemetry,
  pgliteDataDir: string | undefined = process.env.PGLITE_DATA_DIR,
  registeredRoomTypes?: () => string[],
  matchMakerRooms?: () => Promise<MatchmakerRoomDetail[]>,
  roomControl?: RoomControlHandler): express.Express {
  if ((origin !== 'https://dashboard-staging.rdo-rpg.de' && origin !== 'https://dashboard-alpha.rdo-rpg.de') || !key || !/^[a-f0-9]{64}$/.test(key) || !accounts.db) {
    throw new Error('Invalid Dashboard listener configuration');
  }
  const database = accounts.db;
  const adminStore = new AdminStore(database);
  const expectedKey = digest(key);
  const auth = accounts.createDashboardRouter(origin);
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!timingSafeEqual(expectedKey, digest(req.get('x-dashboard-service') ?? ''))) {
      return res.status(403).json({ error: 'service_required' });
    }
    next();
  });
  app.use(express.json({ limit: '4kb' }));
  app.use((req, res, next) => {
    if (req.method === 'POST' && (req.path === '/auth/login' || req.path === '/auth/logout')) {
      return auth(req, res, next);
    }
    next();
  });

  const requireWritableOwner = async (req: express.Request) => {
    if (process.env.RDO_DASHBOARD_WRITES !== '1') throw new AccountError('not_found', 404);
    if (req.get('origin') !== origin || req.get('x-rdo-request') !== '1' || !req.is('application/json')) {
      throw new AccountError('untrusted_request', 403);
    }
    const actor = await auth.requireSession(req);
    if (dashboardRole(actor.profile) !== 'owner') throw new AccountError('owner_required', 403);
    return actor;
  };

  app.post('/data/users/:id/action', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableModerator(req);
      const outcome = await applyAccountAction(database, actor, req.params.id, req.body);
      return res.json({ ok: true, ...outcome });
    })().catch(next);
  });

  app.post('/data/rooms/:roomId/control', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const roomId = req.params.roomId.trim();
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(roomId)) throw new AccountError('invalid_room_id', 400);
      const action = req.body?.action === 'broadcast' || req.body?.action === 'disconnect' ? req.body.action : null;
      if (!action) throw new AccountError('invalid_action', 400);
      const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 240) : undefined;
      if (action === 'broadcast' && !message) throw new AccountError('message_required', 400);
      if (!roomControl) throw new AccountError('room_control_unavailable', 503);
      await roomControl(roomId, action, message);
      await database.query(
        `insert into public.admin_audit_logs (actor_id, tool_source, action, after_state)
         values ($1, 'dashboard', $2, $3::jsonb)`,
        [actor.account_id, `room_control:${action}`, JSON.stringify({ roomId, message: message ?? null })]
      );
      return res.json({ ok: true, roomId, action });
    })().catch(next);
  });

  app.get('/data/users/:id', (req, res, next) => {
    void (async () => {
      const { profile } = await auth.requireSession(req);
      const role = dashboardRole(profile);
      if (role !== 'owner' && role !== 'admin') throw new AccountError('dashboard_forbidden', 403);
      if (!uuidRe.test(req.params.id)) throw new AccountError('invalid_account_id', 400);
      const targetId = req.params.id.toLowerCase();

      const { rows: profRows } = await database.query(
        `select account_id, auth_user_id, display_name, role, is_owner, is_banned, is_muted,
                discord_id, discord_name, created_at, updated_at
         from public.player_profiles where account_id=$1`,
        [targetId]
      );
      if (!profRows.length) throw new AccountError('account_not_found', 404);

      const [credRes, sessRes, leaseRes, spCoinRes, mpCoinRes, charRes, savesRes, auditRes] = await Promise.all([
        database.query('select email, email_confirmed_at, created_at, updated_at from public.user_credentials where account_id=$1', [targetId]),
        database.query('select persistent, recovery, last_seen_at, expires_at, created_at from public.app_sessions where account_id=$1 and expires_at>now() order by last_seen_at desc', [targetId]),
        database.query('select session_id, fence, checkpoint, expires_at from public.gameplay_leases where account_id=$1', [targetId]),
        database.query('select balance::text as balance from public.coin_accounts where account_id=$1', [targetId]),
        database.query('select mode, balance::text as balance from public.mode_coin_accounts where account_id=$1 order by mode', [targetId]),
        database.query('select id, username, created_at from public.characters where account_id=$1', [targetId]),
        database.query('select id, mode, name, saved_at from public.game_saves where account_id=$1 order by saved_at desc limit 20', [targetId]),
        database.query('select actor_id, tool_source, action, before_state, after_state, created_at from public.admin_audit_logs where target_id=$1 order by created_at desc limit 10', [targetId]),
      ]);

      return res.json({
        writable: role === 'owner' && process.env.RDO_DASHBOARD_WRITES === '1',
        profile: profRows[0],
        credentials: credRes.rows[0] ?? null,
        sessions: sessRes.rows,
        lease: leaseRes.rows[0] ?? null,
        wallets: {
          singleplayer: spCoinRes.rows[0]?.balance ?? '0',
          modes: mpCoinRes.rows,
        },
        character: charRes.rows[0] ?? null,
        saves: savesRes.rows,
        auditLogs: auditRes.rows,
      });
    })().catch(next);
  });

  app.post('/data/registrations/activate', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const email = typeof req.body?.emailNormalized === 'string' ? req.body.emailNormalized : '';
      const created = await activatePendingRegistration(database, actor, email);
      return res.json({ ok: true, ...created });
    })().catch(next);
  });

  app.post('/data/registrations/delete', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const email = typeof req.body?.emailNormalized === 'string' ? req.body.emailNormalized : '';
      await deletePendingRegistration(database, actor, email);
      return res.json({ ok: true });
    })().catch(next);
  });

  app.post('/data/staging-invites', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      if (!process.env.RDO_STAGING_INVITE_KEY) throw new AccountError('staging_invites_unconfigured', 503);
      const inviteKey = stagingKey(process.env.RDO_STAGING_INVITE_KEY, 'RDO_STAGING_INVITE_KEY');
      const token = issueStagingToken('invite', inviteKey);
      const verified = verifyStagingToken(token, 'invite', inviteKey);
      if (!verified) throw new AccountError('invite_generation_failed', 500);
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) || null : null;
      await database.query(
        `insert into public.staging_invites (invite_id, created_by, note, expires_at)
         values ($1, $2, $3, to_timestamp($4::double precision))`,
        [verified.id, actor.account_id, note, verified.expiresAt]
      );
      await database.query(
        `insert into public.admin_audit_logs (actor_id, tool_source, action, after_state)
         values ($1, 'dashboard', 'staging_invite:create', $2::jsonb)`,
        [actor.account_id, JSON.stringify({ inviteId: verified.id, note })]
      );
      const url = new URL(INVITE_PATH, STAGING_ORIGIN);
      url.hash = `token=${token}`;
      return res.status(201).json({
        inviteId: verified.id,
        url: url.href,
        expiresAt: new Date(verified.expiresAt * 1000).toISOString(),
        note,
      });
    })().catch(next);
  });

  app.post('/data/staging-invites/send-mail', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 254) : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AccountError('invalid_email', 400);
      }
      const mailKey = process.env.RDO_MAIL_API_KEY;
      const mailFrom = process.env.RDO_MAIL_FROM;
      if (!mailKey || !mailFrom) throw new AccountError('mail_unconfigured', 503);
      if (!process.env.RDO_STAGING_INVITE_KEY) throw new AccountError('staging_invites_unconfigured', 503);

      const inviteKey = stagingKey(process.env.RDO_STAGING_INVITE_KEY, 'RDO_STAGING_INVITE_KEY');
      const token = issueStagingToken('invite', inviteKey);
      const verified = verifyStagingToken(token, 'invite', inviteKey);
      if (!verified) throw new AccountError('invite_generation_failed', 500);
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) || null : null;

      const url = new URL(INVITE_PATH, STAGING_ORIGIN);
      url.hash = `token=${token}`;
      const subject = 'RDO-RPG · Staging-Zugang (Magic-Link)';
      const noteLine = note ? `\nHinweis: ${note}` : '';
      const text = `${subject}${noteLine}\n\nDieser Link ist 30 Minuten gültig (einmalig einlösbar):\n${url.href}`;

      let response: Response;
      try {
        response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + mailKey, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ from: mailFrom, to: [email], subject, text }),
        });
      } catch {
        telemetry.recordMailAttempt('staging_invite', false);
        throw new AccountError('mail_delivery_failed', 502);
      }
      telemetry.recordMailAttempt('staging_invite', response.ok);
      if (!response.ok) throw new AccountError('mail_delivery_failed', 502);

      await database.query(
        `insert into public.staging_invites (invite_id, created_by, note, expires_at, email_sent_to)
         values ($1, $2, $3, to_timestamp($4::double precision), $5)`,
        [verified.id, actor.account_id, note, verified.expiresAt, email]
      );
      await database.query(
        `insert into public.admin_audit_logs (actor_id, tool_source, action, after_state)
         values ($1, 'dashboard', 'staging_invite:send_mail', $2::jsonb)`,
        [actor.account_id, JSON.stringify({ inviteId: verified.id, note, emailSentTo: email })]
      );
      return res.status(201).json({
        ok: true,
        inviteId: verified.id,
        url: url.href,
        emailSentTo: email,
        expiresAt: new Date(verified.expiresAt * 1000).toISOString(),
        note,
      });
    })().catch(next);
  });

  const requireWritableModerator = async (req: express.Request) => {
    if (process.env.RDO_DASHBOARD_WRITES !== '1') throw new AccountError('not_found', 404);
    if (req.get('origin') !== origin || req.get('x-rdo-request') !== '1' || !req.is('application/json')) {
      throw new AccountError('untrusted_request', 403);
    }
    return auth.requireSession(req);
  };

  app.post('/data/insights/reports/:id/resolve', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableModerator(req);
      const nextStatus = req.body?.status === 'dismissed' ? 'dismissed' : req.body?.status === 'resolved' ? 'resolved' : null;
      if (!nextStatus) throw new AccountError('invalid_status', 400);
      await resolveModerationReport(database, actor, req.params.id, nextStatus);
      return res.json({ ok: true });
    })().catch(next);
  });

  app.post('/data/database-health/cleanup', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const deleted = await runDatabaseHygieneCleanup(database, actor);
      return res.json({ ok: true, deleted });
    })().catch(next);
  });

  app.post('/data/staging-invites/revoke', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const inviteId = typeof req.body?.inviteId === 'string' ? req.body.inviteId.trim() : '';
      if (!inviteId) throw new AccountError('invalid_invite_id', 400);
      if (req.body?.confirm !== true) throw new AccountError('confirmation_required', 400);
      const { rows } = await database.query(
        `update public.staging_invites
         set revoked_at = now(), revoked_by = $2
         where invite_id = $1 and revoked_at is null
         returning invite_id, redeemed_ip, note`,
        [inviteId, actor.account_id]
      );
      if (rows.length !== 1) throw new AccountError('invite_not_found', 404);
      await database.query(
        `insert into public.admin_audit_logs (actor_id, tool_source, action, after_state)
         values ($1, 'dashboard', 'staging_invite:revoke', $2::jsonb)`,
        [actor.account_id, JSON.stringify({ inviteId, redeemedIp: rows[0].redeemed_ip, note: rows[0].note })]
      );
      return res.json({ ok: true, inviteId, redeemedIp: rows[0].redeemed_ip });
    })().catch(next);
  });

  app.post('/data/maintenance/prune-sessions', (req, res, next) => {
    void (async () => {
      const actor = await requireWritableOwner(req);
      const result = await adminStore.pruneExpiredAuthState();
      await adminStore.recordAuditLog({
        actorId: actor.account_id,
        toolSource: 'dashboard',
        action: 'prune_expired_auth_state',
        targetId: 'auth_state',
        afterState: result,
      });
      return res.json({ ok: true, ...result });
    })().catch(next);
  });

  app.get('/data/audit-logs', (req, res, next) => {
    void (async () => {
      const { profile } = await auth.requireSession(req);
      if (dashboardRole(profile) !== 'owner') throw new AccountError('owner_required', 403);
      const rawSource = typeof req.query.toolSource === 'string' ? req.query.toolSource : 'all';
      const validSources = new Set(['all', 'worldeditor', 'asset_manager', 'logic_console', 'dashboard', 'ads_manager']);
      if (!validSources.has(rawSource)) {
        throw new AccountError('invalid_tool_source', 400);
      }
      const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
      const offset = Math.max(Number(req.query.offset) || 0, 0);
      const result = await adminStore.getAuditLogs({
        toolSource: rawSource as 'all' | 'worldeditor' | 'asset_manager' | 'logic_console' | 'dashboard' | 'ads_manager',
        limit,
        offset,
      });
      return res.json(result);
    })().catch(next);
  });

  app.get('/data/:view', (req, res, next) => {
    void (async () => {
      const { profile } = await auth.requireSession(req);
      const role = dashboardRole(profile);
      const canViewOperations = role === 'owner' || role === 'admin';
      const writable = role === 'owner' && process.env.RDO_DASHBOARD_WRITES === '1';
      switch (req.params.view) {
        case 'session':
          return res.json({ role, writable, canViewOperations,
            environment: origin.startsWith('https://dashboard-alpha.') ? 'Alpha' : 'Staging',
            revision: process.env.RDO_IMAGE_REVISION ?? null,
            publicOrigin: process.env.PUBLIC_ORIGIN ?? null });
        case 'overview': {
          let multiplayerRooms: number | null = null;
          let multiplayerPlayers: number | null = null;
          let roomProbeFailed = false;
          if (roomTotals) {
            try { ({ rooms: multiplayerRooms, players: multiplayerPlayers } = await roomTotals()); }
            catch { roomProbeFailed = true; }
          }
          const singleplayer = telemetry.singleplayerSessions().length;
          const rooms = multiplayerRooms === null
            ? (singleplayer > 0 ? singleplayer : null)
            : multiplayerRooms + singleplayer;
          const players = multiplayerPlayers === null
            ? (singleplayer > 0 ? singleplayer : null)
            : multiplayerPlayers + singleplayer;
          if (!canViewOperations) {
            return res.json({ rooms, players, multiplayerRooms, multiplayerPlayers, singleplayer, roomProbeFailed });
          }
          let databaseAvailable: boolean | null = null;
          let databaseLatencyMs: number | null = null;
          if (role === 'owner') {
            const dbStart = performance.now();
            try {
              await database.query('select 1');
              databaseAvailable = true;
              databaseLatencyMs = Number((performance.now() - dbStart).toFixed(2));
            } catch {
              databaseAvailable = false;
            }
          }
          const metricsSnap = await telemetry.snapshot(pgliteDataDir);
          return res.json({
            serverAvailable: true,
            databaseAvailable,
            databaseLatencyMs,
            rooms,
            players,
            multiplayerRooms,
            multiplayerPlayers,
            singleplayer,
            roomProbeFailed,
            alerts: metricsSnap.alerts,
          });
        }
        case 'metrics': {
          if (!canViewOperations) throw new AccountError('dashboard_forbidden', 403);
          return res.json(await telemetry.snapshot(pgliteDataDir));
        }
        case 'database-health': {
          if (role !== 'owner') throw new AccountError('owner_required', 403);
          return res.json(await readDatabaseHealth({
            db: database,
            pool: accounts.pool,
            pgliteDataDir,
          }));
        }
        case 'service-health': {
          if (!canViewOperations) throw new AccountError('dashboard_forbidden', 403);
          const full = await readServiceHealth({
            db: database,
            telemetry,
            registeredRoomTypes,
          });
          return res.json(projectServiceHealthForRole(full, role === 'owner' ? 'owner' : 'admin'));
        }
        case 'insights': {
          const full = await readAppInsights({
            db: database,
            telemetry,
            matchMakerRooms,
          });
          return res.json(projectAppInsightsForRole(
            full,
            role === 'owner' ? 'owner' : role === 'admin' ? 'admin' : 'gamemaster',
          ));
        }
        case 'users': {
          if (role !== 'owner' && role !== 'admin' && role !== 'gamemaster') {
            throw new AccountError('dashboard_forbidden', 403);
          }
          const query = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
          const page = Number(req.query.page ?? 0);
          if (!Number.isInteger(page) || page < 0 || page > 10000) {
            throw new AccountError('invalid_page', 400);
          }
          const { rows } = await database.query(`select p.account_id, p.display_name, p.role, p.is_owner, p.is_banned, p.is_muted,
              c.email, c.email_confirmed_at
            from public.player_profiles p
            left join public.user_credentials c on c.account_id = p.account_id
            where strpos(lower(p.display_name), lower($1)) > 0
               or ($3 and strpos(lower(coalesce(c.email, '')), lower($1)) > 0)
               or $1 = ''
               or p.account_id::text = $1
            order by p.created_at desc, p.account_id limit 51 offset $2`, [query, page * 50, role !== 'gamemaster']);
          return res.json({ writable: writable || (process.env.RDO_DASHBOARD_WRITES === '1' && (role === 'admin' || role === 'gamemaster')),
            users: rows.slice(0, 50).map(row => ({
              id: row.account_id,
              name: row.display_name,
              email: role === 'gamemaster' ? null : (row.email ?? null),
              emailConfirmed: role === 'gamemaster' ? false : Boolean(row.email_confirmed_at),
              role: row.role,
              owner: row.is_owner,
              banned: row.is_banned,
              muted: row.is_muted,
            })), more: rows.length > 50 });
        }
        case 'audit': {
          if (!canViewOperations) throw new AccountError('dashboard_forbidden', 403);
          const source = typeof req.query.source === 'string' ? req.query.source.trim().slice(0, 40) : '';
          const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
          const page = Number(req.query.page ?? 0);
          if (!Number.isInteger(page) || page < 0 || page > 10000) throw new AccountError('invalid_page', 400);
          const { rows } = await database.query(
            `select l.id, l.actor_id, actor.display_name as actor_name, l.tool_source, l.action,
                    l.target_id, target.display_name as target_name, l.before_state, l.after_state, l.created_at
             from public.admin_audit_logs l
             left join public.player_profiles actor on actor.account_id = l.actor_id
             left join public.player_profiles target on target.account_id::text = l.target_id
             where ($1 = '' or l.tool_source = $1)
               and ($2 = '' or strpos(lower(coalesce(l.action, '')), lower($2)) > 0
                    or strpos(lower(coalesce(actor.display_name, '')), lower($2)) > 0
                    or strpos(lower(coalesce(target.display_name, '')), lower($2)) > 0
                    or coalesce(l.target_id, '') = $2)
             order by l.created_at desc, l.id desc
             limit 51 offset $3`,
            [source, search, page * 50]
          );
          return res.json({
            roleScope: role === 'owner' ? 'owner' : 'admin',
            entries: rows.slice(0, 50).map((row) => ({
              id: row.id,
              actorId: row.actor_id,
              actorName: row.actor_name ?? null,
              toolSource: row.tool_source,
              action: row.action,
              targetId: row.target_id ?? null,
              targetName: row.target_name ?? null,
              beforeState: role === 'owner' ? row.before_state : redactAuditPii(row.before_state),
              afterState: role === 'owner' ? row.after_state : redactAuditPii(row.after_state),
              createdAt: row.created_at,
            })),
            more: rows.length > 50,
          });
        }
        case 'export': {
          if (role !== 'owner') throw new AccountError('owner_required', 403);
          const format = req.query.format === 'csv' ? 'csv' : 'json';
          const [metrics, dbHealth, svcHealth, insights] = await Promise.all([
            telemetry.snapshot(pgliteDataDir),
            readDatabaseHealth({ db: database, pool: accounts.pool, pgliteDataDir }),
            readServiceHealth({ db: database, telemetry, registeredRoomTypes }),
            readAppInsights({ db: database, telemetry, matchMakerRooms }),
          ]);
          const payload = {
            exportedAt: new Date().toISOString(),
            environment: origin.startsWith('https://dashboard-alpha.') ? 'Alpha' : 'Staging',
            revision: process.env.RDO_IMAGE_REVISION ?? null,
            metrics,
            databaseHealth: dbHealth,
            serviceHealth: svcHealth,
            insights,
          };
          if (format === 'csv') {
            const csvRows = [
              ['section', 'metric', 'value'],
              ['meta', 'exported_at', payload.exportedAt],
              ['meta', 'environment', payload.environment],
              ['meta', 'revision', String(payload.revision ?? 'not_collected')],
              ['server', 'uptime_seconds', String(Math.round(metrics.uptimeSeconds))],
              ['server', 'rss_bytes', String(metrics.rssBytes)],
              ['server', 'ws_open', String(metrics.network.ws.openConnections)],
              ['server', 'http_429', String(metrics.network.http.status429)],
              ['database', 'engine', `${dbHealth.engine.type}:${dbHealth.engine.mode}`],
              ['database', 'latency_ms', String(dbHealth.engine.latencyMs ?? 'unreachable')],
              ['database', 'migrations_applied', `${dbHealth.migrations.appliedCount}/${dbHealth.migrations.expectedCount}`],
              ['service', 'overall_status', svcHealth.overallStatus],
              ['service', 'ads_status', svcHealth.svc6Ads.status],
              ['insights', 'multiplayer_rooms', String(insights.i1Rooms.multiplayerRooms.length)],
              ['insights', 'singleplayer_sessions', String(insights.i1Rooms.singleplayerCount)],
              ['insights', 'open_reports', String(insights.i5Moderation.openReports)],
            ];
            const csvBody = csvRows.map((cols) => cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', 'attachment; filename="rdo-dashboard-diagnostics.csv"');
            return res.send(csvBody);
          }
          res.setHeader('Content-Disposition', 'attachment; filename="rdo-dashboard-diagnostics.json"');
          return res.json(payload);
        }
        case 'registrations': {
          if (!canViewOperations) throw new AccountError('dashboard_forbidden', 403);
          const { rows } = await database.query(
            `select email_normalized, email, display_name, sent_at, token_expires_at, expires_at
             from public.pending_registrations
             where expires_at > now()
             order by sent_at desc limit 100`
          );
          return res.json({ writable, registrations: rows });
        }
        case 'staging-invites': {
          if (role !== 'owner') throw new AccountError('owner_required', 403);
          const { rows } = await database.query(
            `select invite_id, note, created_at, expires_at, redeemed_at, redeemed_ip, user_agent, last_seen_at, revoked_at, email_sent_to
             from public.staging_invites
             order by created_at desc limit 100`
          );
          const nowMs = Date.now();
          return res.json({
            writable,
            configured: Boolean(process.env.RDO_STAGING_INVITE_KEY),
            mailConfigured: Boolean(process.env.RDO_MAIL_API_KEY && process.env.RDO_MAIL_FROM),
            invites: rows.map(row => ({
              ...row,
              online: Boolean(
                row.redeemed_at &&
                !row.revoked_at &&
                row.last_seen_at &&
                nowMs - Date.parse(row.last_seen_at) <= 90_000
              ),
            })),
          });
        }
        default:
          return res.status(404).json({ error: 'not_found' });
      }
    })().catch(next);
  });
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof AccountError) return res.status(err.status).json({ error: err.message });
    if (err instanceof AdminError) return res.status(err.status).json({ error: err.code });
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'invalid_body' });
    res.status(503).json({ error: 'dashboard_unavailable' });
  });
  return app;
}

export function startDashboardListener(
  accounts: AccountRuntimeResult,
  roomTotals: RoomTotals,
  registeredRoomTypes?: () => string[],
  matchMakerRooms?: () => Promise<MatchmakerRoomDetail[]>,
  roomControl?: RoomControlHandler,
): (() => Promise<void>) | undefined {
  const { RDO_DASHBOARD_ORIGIN: origin, RDO_DASHBOARD_INTERNAL_KEY: key } = process.env;
  if (!origin && !key) return;
  const app = createDashboardApp(
    accounts,
    origin ?? '',
    key ?? '',
    roomTotals,
    serverTelemetry,
    process.env.PGLITE_DATA_DIR,
    registeredRoomTypes,
    matchMakerRooms,
    roomControl,
  );
  const listener = app.listen(2568, '0.0.0.0');
  listener.on('error', () => console.error('[Dashboard] Private listener unavailable.'));
  return () => new Promise<void>(resolve => listener.close(() => resolve()));
}
