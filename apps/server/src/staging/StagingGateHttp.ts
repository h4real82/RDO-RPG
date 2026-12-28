import { createHash } from 'node:crypto';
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

export function createStagingGate(db: Database | undefined, env: NodeJS.ProcessEnv = process.env): Router {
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
