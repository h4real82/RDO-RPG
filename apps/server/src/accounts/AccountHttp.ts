import { BANK_CATALOG, BANK_CATALOG_VERSION } from './BankCatalog';
import { Router, Request, Response, NextFunction } from 'express';
import { createHash, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { AccountStore, AccountError, type AccountProfile } from './AccountStore';
import { verifyPassword, hashPassword, ABSENT_ACCOUNT_HASH } from './ScryptAuth';
import { economyMode, registerSessionRoutes } from './SessionHttp';
import type { AccountMail } from './AccountMail';
import { accountBudgetGroup, allowedOrigin, createAuthBudget, type createRegistrationChallenge } from './AuthPolicy';

export function dashboardRole(profile: Pick<AccountProfile, 'role' | 'isOwner'>) {
  if (profile.isOwner === true) return 'owner';
  if (profile.role === 'admin' || profile.role === 'gamemaster') return profile.role;
  return null;
}

export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');

export function seal(value: unknown, key: Buffer): string {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function unseal(value: string, key: Buffer): any {
  const b = Buffer.from(value, 'base64url'), cipher = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
  cipher.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(b.subarray(28)), cipher.final()]).toString('utf8'));
}

export interface AccountConfig {
  origin: string;
  encryptionKey?: Buffer;
  store?: AccountStore;
  discordClientId?: string;
  discordSecret?: string;
  fetch?: typeof fetch;
  sessionManifestPath?: string;
  emailVerification?: boolean;
  sendMail?: AccountMail;
  challengeRequired?: boolean;
  registrationChallenge?: ReturnType<typeof createRegistrationChallenge>;
  discordSessions?: boolean;
  dashboardSession?: boolean;
}

interface AccountSession {
  account_id: string;
  hash: string;
  recovery: boolean;
  profile: AccountProfile;
}

export type RequireSession = (req: Request, allowRecovery?: boolean) => Promise<AccountSession>;

function accountToken(req: Request, dashboardSession: boolean): string {
  const pattern = dashboardSession
    ? /(?:^|;\s*)__Host-rdo_dashboard=([A-Za-z0-9_-]{43})(?:;|$)/
    : /(?:^|;\s*)rdo_session=([A-Za-z0-9_-]{43})(?:;|$)/;
  const m = (req.headers.cookie ?? '').match(pattern);
  if (m?.[1]) return m[1];
  if (dashboardSession) return '';
  const authHeader = req.headers.authorization ?? '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function isTrustedOrigin(req: Request, origin: string): boolean {
  return allowedOrigin(req.get('origin'), origin);
}

function text(value: unknown, min: number, max: number): string {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) {
    throw new AccountError('invalid_input', 400);
  }
  return value.trim();
}

function password(value: unknown): string {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) {
    throw new AccountError('password_length', 400);
  }
  return value;
}

function existingPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128) {
    throw new AccountError('invalid_input', 400);
  }
  return value;
}

function email(value: unknown): string {
  const v = text(value, 3, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new AccountError('invalid_email', 400);
  return v;
}

export function createAccountRouter(config: AccountConfig): Router & { requireSession: RequireSession } {
  const router = Router(), store = config.store, key = config.encryptionKey;
  const accountsAvailable = Boolean(store);
  const dashboardSession = config.dashboardSession === true;
  const cookieName = dashboardSession ? '__Host-rdo_dashboard' : 'rdo_session';
  const token = (req: Request) => accountToken(req, dashboardSession);
  const sessionHash = (value: string) => hashToken(dashboardSession ? `dashboard:${value}` : value);
  const publicOriginSecure = new URL(config.origin).protocol === 'https:';
  const cookieSecure = (req: Request) => {
    const origin = req.get('origin');
    return publicOriginSecure || Boolean(origin?.startsWith('https://') && isTrustedOrigin(req, config.origin));
  };
  const discordActivityOrigin = (req: Request): boolean => {
    const requestOrigin = req.get('origin');
    if (!requestOrigin || !isTrustedOrigin(req, config.origin)) return false;
    try {
      const url = new URL(requestOrigin);
      return url.protocol === 'https:' && url.origin === requestOrigin && url.hostname.endsWith('.discordsays.com');
    } catch {
      return false;
    }
  };
  const sessionCookieOptions = (req: Request) => {
    if (dashboardSession) return { httpOnly: true, secure: true, sameSite: 'strict' as const, path: '/' };
    const embeddedActivity = discordActivityOrigin(req);
    return {
      httpOnly: true,
      secure: embeddedActivity || cookieSecure(req),
      sameSite: embeddedActivity ? 'none' as const : 'lax' as const,
      ...(embeddedActivity ? { partitioned: true } : {}),
      path: '/api',
    };
  };
  const cookie = (req: Request, res: Response, value: string, persistent = false) =>
    res.cookie(cookieName, value, { ...sessionCookieOptions(req), ...(persistent ? { maxAge: 90 * 86400000 } : {}) });
  const clear = (req: Request, res: Response) => res.clearCookie(cookieName, sessionCookieOptions(req));
  const budget = createAuthBudget();

  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const hasHeader = req.get('x-rdo-request') === '1' || process.env.NODE_ENV !== 'production';
    const validOrigin = dashboardSession ? req.get('origin') === config.origin : isTrustedOrigin(req, config.origin);
    if (!['GET', 'HEAD'].includes(req.method) && (!validOrigin || !hasHeader)) {
      return res.status(403).json({ error: 'untrusted_request' });
    }
    if (req.path === '/auth/capabilities' && req.method === 'GET') {
      return res.json({
        accounts: accountsAvailable,
        password: accountsAvailable,
        ...(config.emailVerification ? { emailVerification: true, mailReady: Boolean(config.sendMail) } : {}),
        ...(config.challengeRequired ? { challengeRequired: true, challengeSiteKey: config.registrationChallenge?.siteKey } : {}),
        discordSessions: Boolean(config.discordSessions),
        discordLink: accountsAvailable && Boolean(config.discordClientId && config.discordSecret)
      });
    }
    if (!accountsAvailable) return res.status(503).json({ error: 'accounts_unavailable' });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return budget(req, res, next, accountBudgetGroup(req.path));
    next();
  });

  const route = (fn: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => { void fn(req, res).catch(next); };

  async function issueNativeSession(
    req: Request,
    res: Response,
    accountId: string,
    emailAddr: string,
    persistent: boolean,
    recovery = false,
    expectedPasswordHash?: string
  ): Promise<string> {
    const tokenVal = randomBytes(32).toString('base64url');
    const tokenH = sessionHash(tokenVal);
    const oldTok = token(req);
    const sessionObj = { native: true, accountId, email: emailAddr };
    const cipher = key?.length === 32
      ? seal(sessionObj, key)
      : Buffer.from(JSON.stringify(sessionObj)).toString('base64url');

    await store!.createSession(tokenH, accountId, cipher, persistent, recovery, oldTok ? sessionHash(oldTok) : undefined, expectedPasswordHash);
    cookie(req, res, tokenVal, persistent);
    return tokenVal;
  }

  async function requireSession(req: Request, allowRecovery = false): Promise<AccountSession> {
    const value = token(req);
    if (!value) throw new AccountError('sign_in_required', 401);
    const hash = sessionHash(value), row = await store!.session(hash);
    if (!row) throw new AccountError('sign_in_required', 401);
    if (row.recovery && !allowRecovery) throw new AccountError('password_update_required', 403);

    let sessionPayload: { native?: boolean; accountId?: string } | null = null;
    try {
      sessionPayload = key?.length === 32
        ? unseal(row.provider_cipher, key)
        : JSON.parse(Buffer.from(row.provider_cipher, 'base64url').toString('utf8'));
    } catch {
      throw new AccountError('sign_in_required', 401);
    }
    if (!sessionPayload?.native || sessionPayload.accountId !== row.account_id) {
      throw new AccountError('sign_in_required', 401);
    }

    const profile = await store!.profile(row.account_id);
    if (profile.isBanned) throw new AccountError('account_banned', 403);
    if (dashboardSession && !dashboardRole(profile)) throw new AccountError('dashboard_forbidden', 403);
    return { account_id: row.account_id, hash, recovery: row.recovery, profile };
  }

  function sendAccountLink(address: string | null, purpose: 'email' | 'recovery', raw: string) {
    if (!address || !config.sendMail) return;
    void config.sendMail(address, purpose, raw).catch(() => console.warn('[AccountMail] Delivery failed.'));
  }

  async function requestRegistration(address: string, name: string | null, res: Response) {
    if (!config.emailVerification || !config.sendMail) throw new AccountError('mail_unavailable', 503);
    const raw = randomBytes(32).toString('base64url');
    const recipient = await store!.queueRegistration(address, name, hashToken(raw));
    res.status(202).json({ state: 'verification-required' });
    sendAccountLink(recipient, 'email', raw);
  }

  router.post('/auth/register', route(async (req, res) => {
    const name = text(req.body?.displayName, 1, 80);
    const address = email(req.body?.email);
    if (config.challengeRequired) {
      if (!config.registrationChallenge) throw new AccountError('challenge_unavailable', 503);
      const challengeToken = req.body?.challengeToken;
      if (typeof challengeToken !== 'string' || !challengeToken || challengeToken.length > 2048) {
        throw new AccountError('challenge_required', 400);
      }
      const passed = await config.registrationChallenge.verify(challengeToken).catch(() => {
        throw new AccountError('challenge_unavailable', 503);
      });
      if (!passed) throw new AccountError('challenge_failed', 400);
    }
    if (config.emailVerification) return requestRegistration(address, name, res);
    const pass = password(req.body?.password);
    const passHash = await hashPassword(pass);
    const profile = await store!.registerNative({ email: address, displayName: name, passwordHash: passHash });
    const tokenVal = await issueNativeSession(req, res, profile.id, address, true);
    res.status(201).json({
      profile,
      user: {
        id: profile.id,
        username: profile.displayName,
        role: (profile.role ?? 'user').toUpperCase(),
        isOwner: Boolean(profile.isOwner)
      },
      ...(!req.get('sec-fetch-site') ? { token: tokenVal } : {})
    });
  }));

  router.post('/auth/resend', route(async (req, res) => requestRegistration(email(req.body?.email), null, res)));

  router.post('/auth/login', route(async (req, res) => {
    const rawInput = req.body?.email ?? req.body?.username ?? req.body?.identifier;
    const pass = existingPassword(req.body?.password);
    const input = text(rawInput, 1, 254);

    const credRow = await store!.findCredentials(input);
    const match = await verifyPassword(pass, credRow?.password_hash ?? ABSENT_ACCOUNT_HASH);
    if (!credRow || !match) throw new AccountError('invalid_credentials', 401);

    const persistent = !dashboardSession && req.body?.remember === true;
    const profile = await store!.profile(credRow.account_id);
    if (profile.isBanned) throw new AccountError('account_banned', 403);
    if (dashboardSession && !dashboardRole(profile)) throw new AccountError('dashboard_forbidden', 403);
    const tokenVal = await issueNativeSession(req, res, profile.id, credRow.email, persistent, false, credRow.password_hash);
    if (dashboardSession) return res.json({ ok: true });

    return res.json({
      profile,
      user: {
        id: profile.id,
        username: profile.displayName,
        role: (profile.role ?? 'user').toUpperCase(),
        isOwner: Boolean(profile.isOwner)
      },
      ...(!req.get('sec-fetch-site') ? { token: tokenVal } : {})
    });
  }));

  router.post('/auth/verify', route(async (req, res) => {
    const type = req.body?.type;
    if (type !== 'email' && type !== 'recovery') throw new AccountError('invalid_input', 400);
    const rawToken = text(req.body?.tokenHash, 16, 512);
    if (config.emailVerification && type === 'email') {
      if (!/^[A-Za-z0-9_-]{43}$/.test(rawToken)) throw new AccountError('verification_failed', 400);
      const newPassword = await hashPassword(password(req.body?.password));
      if (!await store!.confirmRegistration(hashToken(rawToken), newPassword)) {
        throw new AccountError('verification_failed', 400);
      }
      return res.json({ state: 'signed-out', verified: true });
    }
    if (config.emailVerification) throw new AccountError('verification_failed', 400);
    const consumed = await store!.consumeAuthToken(hashToken(rawToken), type === 'email' ? 'verify' : 'reset');
    if (!consumed) throw new AccountError('verification_failed', 400);

    const profile = await store!.profile(consumed.accountId);
    const recovery = type === 'recovery';
    if (profile.isBanned) throw new AccountError('account_banned', 403);
    await issueNativeSession(req, res, profile.id, consumed.email, true, recovery);
    res.json({ profile: recovery ? null : profile, state: recovery ? 'password-update' : 'authenticated' });
  }));

  router.post('/auth/password-reset', route(async (req, res) => {
    if (!config.emailVerification || !config.sendMail) throw new AccountError('password_reset_unavailable', 503);
    const address = email(req.body?.email);
    const raw = randomBytes(32).toString('base64url');
    const recipient = await store!.queuePasswordReset(address, hashToken(raw));
    res.status(202).json({ accepted: true });
    sendAccountLink(recipient, 'recovery', raw);
  }));
  router.post('/auth/password-reset/confirm', route(async (req, res) => {
    if (!config.emailVerification) throw new AccountError('password_reset_unavailable', 503);
    const raw = text(req.body?.tokenHash, 43, 43);
    const newHash = await hashPassword(password(req.body?.password));
    if (!await store!.confirmPasswordReset(hashToken(raw), newHash)) throw new AccountError('verification_failed', 400);
    clear(req, res);
    return res.json({ state: 'signed-out', reset: true });
  }));

  const updatePasswordHandler = route(async (req, res) => {
    const row = await requireSession(req, true);
    const pass = password(req.body?.password ?? req.body?.newPassword);

    if (!row.recovery) {
      const currentPass = existingPassword(req.body?.currentPassword ?? req.body?.oldPassword);
      const cred = (await store!.db.query(
        `select password_hash from public.user_credentials where account_id = $1 limit 1`,
        [row.account_id]
      )).rows[0];
      if (!cred) throw new AccountError('invalid_credentials', 401);
      const match = await verifyPassword(currentPass, cred.password_hash);
      if (!match) throw new AccountError('invalid_credentials', 401);
    }

    const newHash = await hashPassword(pass);
    await store!.updatePassword(row.account_id, newHash);
    clear(req, res);
    return res.json({ state: 'signed-out' });
  });

  router.post('/auth/password-update', updatePasswordHandler);
  router.post('/auth/change-password', updatePasswordHandler);

  for (const all of [false, true]) {
    router.post(all ? '/auth/logout-all' : '/auth/logout', route(async (req, res) => {
      if (all) await requireSession(req, true);
      if (token(req)) await store!.revoke(sessionHash(token(req)), !dashboardSession && all);
      clear(req, res);
      res.json({ state: 'signed-out' });
    }));
  }

  router.get('/me', route(async (req, res) => {
    const s = await requireSession(req);
    const mode = economyMode(req);
    res.json({
      profile: mode === 'singleplayer' ? s.profile : await store!.profile(s.account_id, mode),
      capabilities: {
        password: true,
        discordLink: Boolean(config.discordClientId && config.discordSecret),
        persistentGameplay: true,
        discordSessions: Boolean(config.discordSessions)
      }
    });
  }));

  router.patch('/me', route(async (req, res) => {
    const s = await requireSession(req);
    res.json({ profile: await store!.rename(s.account_id, text(req.body?.displayName, 1, 80)) });
  }));

  router.get('/me/inventory', route(async (req, res) => {
    const s = await requireSession(req);
    res.json({ inventory: (await store!.profile(s.account_id, economyMode(req))).inventory });
  }));

  router.get('/me/wallet', route(async (req, res) => {
    const s = await requireSession(req);
    res.json({ coins: (await store!.profile(s.account_id, economyMode(req))).coins });
  }));

  router.get('/me/bank', route(async (req, res) => {
    const s = await requireSession(req);
    res.json({ profile: await store!.profile(s.account_id, economyMode(req)), catalog: BANK_CATALOG, catalogVersion: BANK_CATALOG_VERSION });
  }));

  router.post('/me/bank/sell', route(async (req, res) => {
    const s = await requireSession(req);
    res.json({ profile: await store!.sellItem(s.account_id, text(req.body?.itemId, 36, 36), text(req.body?.requestId, 8, 100), economyMode(req)) });
  }));

  router.get('/me/wallet/entries', route(async (req, res) => {
    const s = await requireSession(req);
    res.json({ entries: await store!.entries(s.account_id, economyMode(req)) });
  }));

  router.post('/discord/link/start', route(async (req, res) => {
    const s = await requireSession(req);
    if (!config.discordClientId || !config.discordSecret) throw new AccountError('discord_unavailable', 503);
    const state = randomBytes(32).toString('base64url');
    await store!.db.query('delete from public.discord_link_flows where expires_at<=now()');
    await store!.db.query('insert into public.discord_link_flows(state_hash,token_hash) values($1,$2)', [hashToken(state), s.hash]);
    const q = new URLSearchParams({
      client_id: config.discordClientId,
      response_type: 'code',
      scope: 'identify',
      redirect_uri: config.origin + '/api/discord/link/callback',
      state
    });
    res.json({ url: 'https://discord.com/oauth2/authorize?' + q });
  }));

  router.get('/discord/link/callback', route(async (req, res) => {
    const s = await requireSession(req), state = text(req.query.state, 16, 200), code = text(req.query.code, 1, 512);
    if (req.query.iss !== 'https://discord.com') throw new AccountError('invalid_oauth_issuer', 400);
    const flow = await store!.db.query(
      'delete from public.discord_link_flows where state_hash=$1 and token_hash=$2 and expires_at>now() returning state_hash',
      [hashToken(state), s.hash]
    );
    if (!flow.rows.length) throw new AccountError('invalid_oauth_state', 400);
    const httpFetch = config.fetch ?? fetch;
    const r = await httpFetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.discordClientId!,
        client_secret: config.discordSecret!,
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.origin + '/api/discord/link/callback'
      })
    });
    if (!r.ok) throw new AccountError('discord_link_failed', 400);
    const data = await r.json() as any;
    const userResponse = await httpFetch('https://discord.com/api/users/@me', {
      headers: { Authorization: 'Bearer ' + data.access_token },
      signal: AbortSignal.timeout(8000)
    });
    if (!userResponse.ok) throw new AccountError('discord_link_failed', 400);
    const u = await userResponse.json() as any;
    if (typeof u.id !== 'string' || !/^\d{17,20}$/.test(u.id)) throw new AccountError('discord_link_failed', 400);
    await store!.linkDiscord(s.account_id, {
      id: u.id,
      name: String(u.global_name ?? u.username ?? 'Discord').slice(0, 80),
      avatar: typeof u.avatar === 'string' ? u.avatar : null
    });
    res.redirect(303, config.origin + '/?account=profile');
  }));

  router.post('/discord/unlink', route(async (req, res) => {
    const s = await requireSession(req);
    const cred = (await store!.db.query(
      `select password_hash from public.user_credentials where account_id = $1 limit 1`,
      [s.account_id]
    )).rows[0];
    if (!cred) throw new AccountError('invalid_credentials', 401);
    const match = await verifyPassword(existingPassword(req.body?.password), cred.password_hash);
    if (!match) throw new AccountError('invalid_credentials', 401);
    await store!.unlinkDiscord(s.account_id);
    return res.json({ profile: await store!.profile(s.account_id) });
  }));

  if (store) registerSessionRoutes(router, store, route, requireSession, config.sessionManifestPath);

  router.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    const known = error instanceof AccountError;
    if (known && (error.code === 'sign_in_required' || error.code === 'account_banned')) clear(req, res);
    if (!known) console.error('[AccountHttp Error]', error);
    res.status(known ? error.status : 503).json({ error: known ? error.code : 'accounts_unavailable' });
  });

  return Object.assign(router, { requireSession });
}
