import { createHash, randomBytes } from 'node:crypto';
import { Router, urlencoded, type Request, type Response } from 'express';

const ALPHA_ORIGIN = 'https://alpha.rdo-rpg.de';
const ASSET_ORIGIN = 'https://assets-alpha.rdo-rpg.de';
const WORLD_EDITOR_ORIGIN = 'https://world-editor-alpha.rdo-rpg.de';
const launchScript = "document.getElementById('sso-launch')?.requestSubmit();";
const launchHash = createHash('sha256').update(launchScript).digest('base64');

type SessionRequester = (req: Request) => Promise<{ profile: { isOwner?: boolean; role?: string } }>;

function privateResponse(res: Response): Response {
  return res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
}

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

export function createAlphaSubdomainSso(
  env: NodeJS.ProcessEnv = process.env,
  requireSession?: SessionRequester,
): Router {
  const router = Router({ caseSensitive: true, strict: true });
  if (env.PUBLIC_ORIGIN !== ALPHA_ORIGIN || !requireSession) return router;

  const parseForm = urlencoded({ extended: false, limit: '1kb', parameterLimit: 2 });
  const alphaHost = new URL(ALPHA_ORIGIN).host;

  const mountHandoff = (cfg: {
    launchPath: string;
    exchangePath: string;
    targetOrigin: string;
    title: string;
  }): void => {
    const handoffs = new Map<string, { session: string; redirectTo: string; expiresAt: number }>();

    router.get(cfg.launchPath, async (req, res) => {
      privateResponse(res);
      if (req.get('host') !== alphaHost) {
        res.sendStatus(403);
        return;
      }
      try {
        const session = req.headers.cookie?.match(/(?:^|;\s*)rdo_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
        if (!session) {
          res.redirect(303, '/?view=app-concept&screen=admin');
          return;
        }
        const { profile } = await requireSession(req);
        if (!profile.isOwner && profile.role !== 'admin' && profile.role !== 'gamemaster') {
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
        const redirectTo = safeHandoffRedirect(req.query);
        handoffs.set(code, { session, redirectTo, expiresAt: now + 60_000 });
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

    router.post(cfg.exchangePath, parseForm, (req, res) => {
      privateResponse(res);
      if (req.get('origin') !== ALPHA_ORIGIN || req.get('host') !== new URL(cfg.targetOrigin).host) {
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
      if (!handoff || handoff.expiresAt <= Date.now()) {
        res.sendStatus(403);
        return;
      }
      res.cookie('rdo_session', handoff.session, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/api',
      });
      res.redirect(303, handoff.redirectTo);
    });
  };

  mountHandoff({
    launchPath: '/api/alpha-sso/asset-manager',
    exchangePath: '/api/alpha-sso/asset-exchange',
    targetOrigin: ASSET_ORIGIN,
    title: 'Asset-Manager öffnen',
  });

  mountHandoff({
    launchPath: '/api/alpha-sso/world-editor',
    exchangePath: '/api/alpha-sso/world-editor-exchange',
    targetOrigin: WORLD_EDITOR_ORIGIN,
    title: 'World-Editor öffnen',
  });

  return router;
}
