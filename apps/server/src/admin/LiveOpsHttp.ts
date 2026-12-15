import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { AccountRuntimeResult } from '../accounts/AccountRuntime';
import { liveOpsRole } from '../accounts/AccountHttp';
import { AccountError } from '../accounts/AccountStore';
import { applyAccountAction } from './LiveOpsActions';

const digest = (value: string) => createHash('sha256').update(value).digest();

type RoomTotals = () => Promise<{ rooms: number; players: number }>;

export function createLiveOpsApp(accounts: AccountRuntimeResult, origin: string, key: string,
  roomTotals?: RoomTotals): express.Express {
  if ((origin !== 'https://liveops-staging.rdo-rpg.de' && origin !== 'https://liveops-alpha.rdo-rpg.de') || !key || !/^[a-f0-9]{64}$/.test(key) || !accounts.db) {
    throw new Error('Invalid LiveOps listener configuration');
  }
  const database = accounts.db;
  const expectedKey = digest(key);
  const auth = accounts.createLiveOpsRouter(origin);
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!timingSafeEqual(expectedKey, digest(req.get('x-liveops-service') ?? ''))) {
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

  app.post('/data/users/:id/action', (req, res, next) => {
    void (async () => {
      if (process.env.RDO_LIVEOPS_WRITES !== '1') return res.status(404).json({ error: 'not_found' });
      if (req.get('origin') !== origin || req.get('x-rdo-request') !== '1' || !req.is('application/json')) {
        return res.status(403).json({ error: 'untrusted_request' });
      }
      const actor = await auth.requireSession(req);
      if (liveOpsRole(actor.profile) !== 'owner') throw new AccountError('owner_required', 403);
      await applyAccountAction(database, actor, req.params.id, req.body);
      return res.json({ ok: true });
    })().catch(next);
  });

  let previousCpu = process.cpuUsage();
  let previousTime = process.hrtime.bigint();
  app.get('/data/:view', (req, res, next) => {
    void (async () => {
      const { profile } = await auth.requireSession(req);
      const role = liveOpsRole(profile);
      const canViewOperations = role === 'owner' || role === 'admin';
      const writable = role === 'owner' && process.env.RDO_LIVEOPS_WRITES === '1';
      switch (req.params.view) {
        case 'session':
          return res.json({ role, writable, canViewOperations,
            environment: origin.startsWith('https://liveops-alpha.') ? 'Alpha' : 'Staging',
            revision: process.env.RDO_IMAGE_REVISION ?? null });
        case 'overview': {
          let rooms: number | null = null;
          let players: number | null = null;
          let roomProbeFailed = false;
          if (roomTotals) {
            try { ({ rooms, players } = await roomTotals()); }
            catch { roomProbeFailed = true; }
          }
          if (!canViewOperations) return res.json({ rooms, players, roomProbeFailed });
          let databaseAvailable: boolean | null = null;
          if (role === 'owner') {
            try { await database.query('select 1'); databaseAvailable = true; }
            catch { databaseAvailable = false; }
          }
          return res.json({ serverAvailable: true, databaseAvailable, rooms, players, roomProbeFailed, alerts: null });
        }
        case 'metrics': {
          if (!canViewOperations) throw new AccountError('liveops_forbidden', 403);
          const now = process.hrtime.bigint();
          const cpu = process.cpuUsage();
          const elapsed = Number(now - previousTime) / 1000;
          const percent = elapsed > 0
            ? ((cpu.user - previousCpu.user + cpu.system - previousCpu.system) / elapsed) * 100
            : null;
          previousTime = now;
          previousCpu = cpu;
          return res.json({ uptimeSeconds: process.uptime(), rssBytes: process.memoryUsage.rss(),
            cpuPercent: percent, sampledAt: new Date().toISOString() });
        }
        case 'users': {
          if (!canViewOperations) throw new AccountError('liveops_forbidden', 403);
          const query = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
          const page = Number(req.query.page ?? 0);
          if (!Number.isInteger(page) || page < 0 || page > 10000) {
            throw new AccountError('invalid_page', 400);
          }
          const { rows } = await database.query(`select account_id, display_name, role, is_owner, is_banned, is_muted
            from public.player_profiles
            where strpos(lower(display_name), lower($1)) > 0 or $1 = '' or account_id::text = $1
            order by created_at desc, account_id limit 51 offset $2`, [query, page * 50]);
          return res.json({ writable, users: rows.slice(0, 50).map(row => ({
            id: row.account_id, name: row.display_name, role: row.role, owner: row.is_owner,
            banned: row.is_banned, muted: row.is_muted,
          })), more: rows.length > 50 });
        }
        default:
          return res.status(404).json({ error: 'not_found' });
      }
    })().catch(next);
  });
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof AccountError) return res.status(err.status).json({ error: err.message });
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'invalid_body' });
    res.status(503).json({ error: 'liveops_unavailable' });
  });
  return app;
}

export function startLiveOpsListener(accounts: AccountRuntimeResult, roomTotals: RoomTotals): (() => Promise<void>) | undefined {
  const { RDO_LIVEOPS_ORIGIN: origin, RDO_LIVEOPS_INTERNAL_KEY: key } = process.env;
  if (!origin && !key) return;
  const app = createLiveOpsApp(accounts, origin ?? '', key ?? '', roomTotals);
  const listener = app.listen(2568, '0.0.0.0');
  listener.on('error', () => console.error('[LiveOps] Private listener unavailable.'));
  return () => new Promise<void>(resolve => listener.close(() => resolve()));
}
