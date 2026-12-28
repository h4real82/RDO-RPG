import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const origin = process.env.RDO_DASHBOARD_ORIGIN;
const key = process.env.RDO_DASHBOARD_INTERNAL_KEY;
const upstream = process.env.RDO_DASHBOARD_UPSTREAM ?? 'http://server:2568';
if (!origin || new URL(origin).origin !== origin || !origin.startsWith('https://') ||
    !/^[a-f0-9]{64}$/.test(key ?? '')) {
  throw new Error('Invalid Dashboard service configuration');
}

const assets = new Map(await Promise.all([
  ['/dashboard.css', 'text/css; charset=utf-8'],
  ['/dashboard.js', 'text/javascript; charset=utf-8'],
].map(async ([path, mime]) => [path, { mime, body: await readFile(new URL('.' + path, import.meta.url)) }])));
const shell = await readFile(new URL('./dashboard.html', import.meta.url));
const login = await readFile(new URL('./login.html', import.meta.url));
const allowed = new Set([
  'POST /auth/login', 'POST /auth/logout',
  'GET /data/session', 'GET /data/overview', 'GET /data/metrics',
  'GET /data/database-health', 'POST /data/database-health/cleanup',
  'GET /data/service-health', 'GET /data/insights',
  'GET /data/audit', 'GET /data/export',
  'GET /data/users', 'GET /data/registrations',
  'POST /data/registrations/activate', 'POST /data/registrations/delete',
  'GET /data/staging-invites', 'POST /data/staging-invites',
  'POST /data/staging-invites/send-mail', 'POST /data/staging-invites/revoke',
]);

function reply(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: message }));
}

async function requestBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 4096) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function adapter(req, path, body) {
  const headers = { 'x-dashboard-service': key };
  const cookie = (req.headers.cookie ?? '').match(/(?:^|;\s*)(__Host-rdo_dashboard=[A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
  if (cookie) headers.cookie = cookie;
  if (body) {
    headers.origin = origin;
    headers['content-type'] = 'application/json';
    headers['x-rdo-request'] = '1';
  }
  return fetch(upstream + path, { method: req.method, headers, body,
    redirect: 'error', signal: AbortSignal.timeout(6000) });
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try {
    const url = new URL(req.url, origin);
    const path = url.pathname;
    if (url.origin !== origin || req.headers.host !== new URL(origin).host) return reply(res, 421, 'invalid_host');
    if (req.method === 'GET' && path === '/') {
      const session = await adapter(req, '/data/session');
      await session.body?.cancel();
      if (![200, 401, 403].includes(session.status)) return reply(res, 503, 'dashboard_unavailable');
      res.writeHead(session.status === 403 ? 403 : 200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(session.ok ? shell : login);
    }
    const asset = assets.get(path);
    if (req.method === 'GET' && asset) {
      res.writeHead(200, { 'Content-Type': asset.mime });
      return res.end(asset.body);
    }
    const accountAction = req.method === 'POST' && /^\/data\/users\/[a-f\d-]{36}\/action$/i.test(path);
    const accountDetail = req.method === 'GET' && /^\/data\/users\/[a-f\d-]{36}$/i.test(path);
    const reportResolve = req.method === 'POST' && /^\/data\/insights\/reports\/[a-f\d-]{36}\/resolve$/i.test(path);
    const roomControl = req.method === 'POST' && /^\/data\/rooms\/[A-Za-z0-9_-]{1,64}\/control$/.test(path);
    if (!accountAction && !accountDetail && !reportResolve && !roomControl && !allowed.has(req.method + ' ' + path)) {
      return reply(res, 404, 'not_found');
    }
    let body;
    if (req.method === 'POST') {
      if (req.headers.origin !== origin || req.headers['x-rdo-request'] !== '1' ||
          req.headers['content-type'] !== 'application/json') {
        return reply(res, 403, 'untrusted_request');
      }
      body = await requestBody(req);
      if (!body) return reply(res, 413, 'body_too_large');
    }
    const response = await adapter(req, path + url.search, body);
    const responseBody = await response.text();
    const cookie = response.headers.getSetCookie();
    if (cookie.length) res.setHeader('Set-Cookie', cookie);
    const headers = { 'Content-Type': response.headers.get('content-type') ?? 'application/json; charset=utf-8' };
    const disposition = response.headers.get('content-disposition');
    if (disposition) headers['Content-Disposition'] = disposition;
    res.writeHead(response.status, headers);
    res.end(responseBody);
  } catch {
    reply(res, 503, 'dashboard_unavailable');
  }
}).listen(3001, '0.0.0.0');
