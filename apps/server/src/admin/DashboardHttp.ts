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

export function createDashboardApp(accounts: AccountRuntimeResult, origin: string, key: string,
  roomTotals?: RoomTotals, telemetry: ServerTelemetry = serverTelemetry,
  pgliteDataDir: string | undefined = process.env.PGLITE_DATA_DIR): express.Express {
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
      const actor = await requireWritableOwner(req);
      await applyAccountAction(database, actor, req.params.id, req.body);
      return res.json({ ok: true });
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

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + mailKey, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ from: mailFrom, to: [email], subject, text }),
      });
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
            revision: process.env.RDO_IMAGE_REVISION ?? null });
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
          if (role === 'owner') {
            try { await database.query('select 1'); databaseAvailable = true; }
            catch { databaseAvailable = false; }
          }
          return res.json({
            serverAvailable: true,
            databaseAvailable,
            rooms,
            players,
            multiplayerRooms,
            multiplayerPlayers,
            singleplayer,
            roomProbeFailed,
            alerts: null,
          });
        }
        case 'metrics': {
          if (!canViewOperations) throw new AccountError('dashboard_forbidden', 403);
          return res.json(await telemetry.snapshot(pgliteDataDir));
        }
        case 'users': {
          if (!canViewOperations) throw new AccountError('dashboard_forbidden', 403);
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
               or strpos(lower(coalesce(c.email, '')), lower($1)) > 0
               or $1 = ''
               or p.account_id::text = $1
            order by p.created_at desc, p.account_id limit 51 offset $2`, [query, page * 50]);
          return res.json({ writable, users: rows.slice(0, 50).map(row => ({
            id: row.account_id, name: row.display_name, email: row.email ?? null,
            emailConfirmed: Boolean(row.email_confirmed_at),
            role: row.role, owner: row.is_owner, banned: row.is_banned, muted: row.is_muted,
          })), more: rows.length > 50 });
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

export function startDashboardListener(accounts: AccountRuntimeResult, roomTotals: RoomTotals): (() => Promise<void>) | undefined {
  const { RDO_DASHBOARD_ORIGIN: origin, RDO_DASHBOARD_INTERNAL_KEY: key } = process.env;
  if (!origin && !key) return;
  const app = createDashboardApp(accounts, origin ?? '', key ?? '', roomTotals);
  const listener = app.listen(2568, '0.0.0.0');
  listener.on('error', () => console.error('[Dashboard] Private listener unavailable.'));
  return () => new Promise<void>(resolve => listener.close(() => resolve()));
}
