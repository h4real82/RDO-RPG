import { createHash, randomBytes } from 'node:crypto';
import { Router, urlencoded, type Request, type Response } from 'express';
import type { Database } from '../accounts/AccountStore';
import { exactProxyPeers, forwardedAddress } from '../accounts/AuthPolicy';
import {
  COOKIE_AGE_SECONDS, INVITE_PATH, issueStagingToken, STAGING_COOKIE, STAGING_ORIGIN,
  stagingKey, VERIFY_PATH, verifyStagingToken,
} from './StagingTokens';

// Keep the fragment out of request URLs, referrers and the current history entry.
const confirmationScript = `
const token = new URLSearchParams(location.hash.slice(1)).get('token');
history.replaceState(null, '', location.pathname);
const form = document.getElementById('invite-form');
const button = document.getElementById('invite-submit');
const status = document.getElementById('invite-status');
if (form && button && status && token && /^[A-Za-z0-9_.-]{1,100}$/.test(token)) {
  button.disabled = false;
  form.addEventListener('submit', async event => {
    try {
      event.preventDefault();
      button.disabled = true;
      const response = await fetch(form.action, {
        method: 'POST',
        mode: 'cors',
        redirect: 'manual',
        body: new URLSearchParams({ token }),
      });
      if (response.type === 'opaqueredirect') {
        location.replace('/');
        return;
      }
      if (response.status === 403) {
        status.textContent = 'Die Einladung ist ungültig, abgelaufen oder wurde bereits eingelöst.';
        return;
      }
      throw new Error('Einlösung nicht verfügbar');
    } catch {
      status.textContent = 'Die Einladung konnte gerade nicht eingelöst werden.';
      button.disabled = false;
    }
  });
} else if (status) {
  status.textContent = 'Dieser Einladungslink ist unvollständig.';
}
`;
const scriptHash = createHash('sha256').update(confirmationScript).digest('base64');
const assetOrigin = 'https://assets-staging.rdo-rpg.de';
const assetExchangePath = '/api/staging-gate/asset-exchange';
const worldEditorOrigin = 'https://world-editor-staging.rdo-rpg.de';
const worldEditorExchangePath = '/api/staging-gate/world-editor-exchange';
const dashboardExchangePath = '/api/staging-gate/dashboard-exchange';
const launchScript = "document.getElementById('sso-launch')?.requestSubmit();";
const launchHash = createHash('sha256').update(launchScript).digest('base64');

function safeHandoffRedirect(query: Request['query']): string {
  const qs = new URLSearchParams();
  for (const key of ['profile', 'assetId', 'targetId', 'building', 'floor'] as const) {
    const val = query[key];
    if (typeof val === 'string' && /^[A-Za-z0-9._:-]{1,96}$/.test(val)) {
      qs.set(key, val);
    }
  }
  const encoded = qs.toString();
  return encoded ? `/?${encoded}` : '/';
}

type SessionRequester = (req: Request) => Promise<{ profile: { isOwner?: boolean; role?: string } }>;

function privateResponse(res: Response): Response {
  return res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
}

function readStagingCookie(req: Request): string | undefined {
  const prefix = `${STAGING_COOKIE}=`;
  const cookies = (req.headers.cookie ?? '').split(';').map(cookie => cookie.trim());
  const matching = cookies.filter(cookie => cookie.startsWith(prefix));
  return matching.length === 1 ? matching[0].slice(prefix.length) : undefined;
}

export function createStagingGate(
  db: Database | undefined,
  env: NodeJS.ProcessEnv = process.env,
  requireSession?: SessionRequester,
): Router {
  const router = Router({ caseSensitive: true, strict: true });
  if (!env.RDO_STAGING_INVITE_KEY && !env.RDO_STAGING_COOKIE_KEY) return router;
  if (env.PUBLIC_ORIGIN !== STAGING_ORIGIN || !db) {
    throw new Error('The staging gate requires the staging HTTPS origin and a database.');
  }
  const inviteKey = stagingKey(env.RDO_STAGING_INVITE_KEY, 'RDO_STAGING_INVITE_KEY');
  const cookieKey = stagingKey(env.RDO_STAGING_COOKIE_KEY, 'RDO_STAGING_COOKIE_KEY');
  if (inviteKey.equals(cookieKey)) throw new Error('The staging gate requires separate signing keys.');
  const dashboardOrigin = 'https://dashboard-staging.rdo-rpg.de';
  const allowedOrigins = [STAGING_ORIGIN];
  if (env.RDO_DASHBOARD_ORIGIN === dashboardOrigin) allowedOrigins.push(dashboardOrigin);
  const trustProxy = exactProxyPeers(env.RDO_APP_TRUSTED_PROXIES);
  const parseForm = urlencoded({ extended: false, limit: '1kb', parameterLimit: 2 });
  const lastSeenTouchMs = new Map<string, number>();

  if (requireSession) {
    const activeGate = async (gate: string | undefined): Promise<string | null> => {
      const verified = verifyStagingToken(gate, 'cookie', cookieKey);
      if (!verified || !gate) return null;
      const { rows } = await db.query(
        'select revoked_at from public.staging_invites where cookie_id = $1 limit 1',
        [verified.id],
      );
      return rows.length && !rows[0].revoked_at ? gate : null;
    };

    const mountSubdomainHandoff = (cfg: {
      launchPath: string;
      exchangePath: string;
      targetOrigin: string;
      title: string;
      ownerOnly?: boolean;
      forwardSessionCookie?: boolean;
    }): void => {
      const handoffs = new Map<string, { gate: string; session: string; redirectTo: string; expiresAt: number }>();

      router.get(cfg.launchPath, async (req, res) => {
        privateResponse(res);
        if (req.get('host') !== new URL(STAGING_ORIGIN).host) {
          res.sendStatus(403);
          return;
        }
        try {
          const gate = await activeGate(readStagingCookie(req));
          if (!gate) {
            res.sendStatus(403);
            return;
          }
          const session = req.headers.cookie?.match(/(?:^|;\s*)rdo_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
          if (!session) {
            res.sendStatus(401);
            return;
          }
          const { profile } = await requireSession(req);
          const allowed = cfg.ownerOnly
            ? Boolean(profile.isOwner)
            : Boolean(profile.isOwner || profile.role === 'admin' || profile.role === 'gamemaster');
          if (!allowed) {
            res.sendStatus(403);
            return;
          }
          const now = Date.now();
          for (const [code, handoff] of handoffs) {
            if (handoff.expiresAt <= now || handoff.session === session) handoffs.delete(code);
          }
          if (handoffs.size >= 256) {
            res.sendStatus(503);
            return;
          }
          const code = randomBytes(32).toString('base64url');
          const redirectTo = cfg.ownerOnly ? '/' : safeHandoffRedirect(req.query);
          handoffs.set(code, { gate, session, redirectTo, expiresAt: now + 60_000 });
          // A no-referrer policy would serialize Origin as null on this form POST.
          res.set('Referrer-Policy', 'strict-origin');
          res.set('Content-Security-Policy',
            `default-src 'none'; script-src 'sha256-${launchHash}'; form-action ${cfg.targetOrigin}; base-uri 'none'; frame-ancestors 'none'`);
          res.type('html').send(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${cfg.title}</title></head>
<body><form id="sso-launch" method="post" action="${cfg.targetOrigin}${cfg.exchangePath}">
<input type="hidden" name="code" value="${code}"><button type="submit">${cfg.title}</button>
</form><script>${launchScript}</script></body></html>`);
        } catch {
          res.sendStatus(403);
        }
      });

      router.post(cfg.exchangePath, parseForm, async (req, res) => {
        privateResponse(res);
        if (req.get('origin') !== STAGING_ORIGIN || req.get('host') !== new URL(cfg.targetOrigin).host) {
          res.sendStatus(403);
          return;
        }
        const code = req.body?.code;
        if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code)) {
          res.sendStatus(403);
          return;
        }
        const handoff = handoffs.get(code);
        handoffs.delete(code);
        try {
          if (!handoff || handoff.expiresAt <= Date.now() || !await activeGate(handoff.gate)) {
            res.sendStatus(403);
            return;
          }
          const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax' as const };
          res.cookie(STAGING_COOKIE, handoff.gate, { ...cookieOptions, path: '/' });
          if (cfg.forwardSessionCookie !== false) {
            res.cookie('rdo_session', handoff.session, { ...cookieOptions, path: '/api' });
          }
          res.redirect(303, handoff.redirectTo);
        } catch {
          res.sendStatus(503);
        }
      });
    };

    if (env.RDO_STAGING_ASSET_MANAGER === '1') {
      mountSubdomainHandoff({
        launchPath: '/api/staging-gate/asset-manager',
        exchangePath: assetExchangePath,
        targetOrigin: assetOrigin,
        title: 'Asset-Manager öffnen',
      });
    }

    mountSubdomainHandoff({
      launchPath: '/api/staging-gate/world-editor',
      exchangePath: worldEditorExchangePath,
      targetOrigin: worldEditorOrigin,
      title: 'World-Editor öffnen',
    });

    if (env.RDO_DASHBOARD_ORIGIN === dashboardOrigin) {
      mountSubdomainHandoff({
        launchPath: '/api/staging-gate/dashboard',
        exchangePath: dashboardExchangePath,
        targetOrigin: dashboardOrigin,
        title: 'Dashboard öffnen',
        ownerOnly: true,
        forwardSessionCookie: false,
      });
    }
  }

  router.get(INVITE_PATH, (_req, res) => {
    privateResponse(res).set('Content-Security-Policy',
      `default-src 'none'; script-src 'sha256-${scriptHash}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`);
    res.type('html').send(`<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Staging-Einladung</title></head><body>
<h1>Staging-Einladung</h1>
<p id="invite-status">Bestätige die Einladung, um Staging in diesem Browser zu öffnen.</p>
<form id="invite-form" method="post" action="${INVITE_PATH}">
<button id="invite-submit" disabled>Einladung einlösen</button>
</form><noscript>Zum Einlösen muss JavaScript aktiviert sein.</noscript>
<script>${confirmationScript}</script>
</body></html>`);
  });

  router.post(INVITE_PATH, (req, res) => {
    privateResponse(res);
    const requestOrigin = req.get('Origin');
    if (!requestOrigin || !allowedOrigins.includes(requestOrigin) ||
        (requestOrigin === dashboardOrigin && req.get('Host') !== 'dashboard-staging.rdo-rpg.de') ||
        !req.is('application/x-www-form-urlencoded')) {
      res.sendStatus(403);
      return;
    }
    // Handle parser errors here so the error logger never receives an invite form.
    parseForm(req, res, async error => {
      const invite = !error && verifyStagingToken(req.body?.token, 'invite', inviteKey);
      if (!invite) {
        res.sendStatus(403);
        return;
      }
      try {
        const { rows } = await db.query(
          `with expired as (
             delete from public.staging_invite_redemptions where expires_at <= now()
           )
           insert into public.staging_invite_redemptions (invite_id, expires_at)
           select $1, to_timestamp($2::double precision)
           where to_timestamp($2::double precision) > now()
             and not exists (
               select 1 from public.staging_invites si
               where si.invite_id = $1 and si.revoked_at is not null
             )
           on conflict (invite_id) do nothing
           returning invite_id`,
          [invite.id, invite.expiresAt]
        );
        if (rows.length !== 1) {
          res.sendStatus(403);
          return;
        }
        const joinIp = forwardedAddress(req.socket.remoteAddress, req.headers['x-forwarded-for'], trustProxy);
        const ua = (req.get('user-agent') ?? '').slice(0, 200) || null;
        const cookieToken = issueStagingToken('cookie', cookieKey);
        const cookieId = verifyStagingToken(cookieToken, 'cookie', cookieKey)?.id ?? null;
        await db.query(
          `insert into public.staging_invites (invite_id, expires_at, redeemed_at, redeemed_ip, user_agent, cookie_id, last_seen_at)
           values ($1, to_timestamp($2::double precision), now(), $3, $4, $5, now())
           on conflict (invite_id) do update
             set redeemed_at = now(), redeemed_ip = excluded.redeemed_ip, user_agent = excluded.user_agent,
                 cookie_id = excluded.cookie_id, last_seen_at = now()`,
          [invite.id, invite.expiresAt, joinIp, ua, cookieId]
        );
        res.cookie(STAGING_COOKIE, cookieToken, {
          httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: COOKIE_AGE_SECONDS * 1000,
        }).status(303).location('/').end();
      } catch {
        console.error('Staging invite redemption unavailable.');
        res.sendStatus(503);
      }
    });
  });

  router.get(VERIFY_PATH, async (req, res) => {
    privateResponse(res);
    const verified = verifyStagingToken(readStagingCookie(req), 'cookie', cookieKey);
    if (!verified) {
      res.status(403).end();
      return;
    }
    try {
      const { rows } = await db.query(
        `select revoked_at::text as revoked_at from public.staging_invites where cookie_id = $1 limit 1`,
        [verified.id]
      );
      if (rows[0]?.revoked_at) {
        res.status(403).end();
        return;
      }
      const now = Date.now();
      const prevTouch = lastSeenTouchMs.get(verified.id) ?? 0;
      if (now - prevTouch > 15_000) {
        lastSeenTouchMs.set(verified.id, now);
        if (lastSeenTouchMs.size > 500) {
          const oldest = lastSeenTouchMs.keys().next().value;
          if (oldest) lastSeenTouchMs.delete(oldest);
        }
        await db.query(
          `update public.staging_invites set last_seen_at = now() where cookie_id = $1 and revoked_at is null`,
          [verified.id]
        );
      }
      res.status(204).end();
    } catch {
      res.status(503).end();
    }
  });
  return router;
}
