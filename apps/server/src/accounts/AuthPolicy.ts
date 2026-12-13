import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request, Response, NextFunction } from 'express';

export function allowedOrigin(value: string | undefined, publicOrigin: string): boolean {
  if (!value) return true;
  if (value === publicOrigin || (process.env.RDO_TRUSTED_ORIGINS ?? '').split(',').some(origin => origin.trim() === value)) return true;
  if (process.env.NODE_ENV === 'production') return false;
  try {
    const url = new URL(value);
    return url.origin === value && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export function exactProxyPeers(value: string | undefined): (address: string) => boolean {
  const normalize = (address: string) => address.toLowerCase().replace(/^::ffff:/, '');
  const peers = new Set((value ?? '').split(',').map(part => normalize(part.trim())).filter(address => isIP(address)));
  return address => peers.has(normalize(address));
}

// Each tuple is requests per minute for source IP, identifier and the route group.
const budgets = {
  register: [12, 3, 60],
  resend: [12, 3, 60],
  login: [40, 8, 200],
  reset: [12, 3, 60],
  verify: [20, 6, 100],
  discord: [40, 8, 200],
  matchmaking: [80, 0, 400],
  mutation: [30, 0, 400],
} as const;
type Group = keyof typeof budgets;

export function createAuthBudget() {
  const limitRequest = createRequestBudget();
  return (req: Request, res: Response, next: NextFunction, group: Group) => {
    const identity = req.body?.email ?? req.body?.username ?? req.body?.identifier
      ?? req.body?.tokenHash ?? req.body?.activityId ?? req.body?.code;
    const retry = limitRequest(group, req.ip, identity);
    if (retry) {
      return res.set('Retry-After', String(retry)).set('Cache-Control', 'no-store')
        .status(429).json({ error: 'rate_limited' });
    }
    next();
  };
}

export function createRequestBudget() {
  let minute = -1;
  const counts = new Map<string, number>();
  return (group: Group, ip: string | undefined, identity?: unknown): number => {
    const now = Date.now();
    const current = Math.floor(now / 60_000);
    if (minute !== current) { minute = current; counts.clear(); }
    const [ipLimit, identityLimit, serviceLimit] = budgets[group];
    const keys: [string, number][] = [
      [`${group}:ip:${ip ?? 'unknown'}`, ipLimit],
      [`${group}:service`, serviceLimit],
    ];
    if (identityLimit && typeof identity === 'string') {
      const hash = createHash('sha256').update(identity.trim().toLowerCase().slice(0, 512)).digest('hex');
      keys.push([`${group}:identity:${hash}`, identityLimit]);
    }
    if (keys.some(([key, limit]) => (counts.get(key) ?? 0) >= limit)) {
      return Math.ceil((60_000 - now % 60_000) / 1000);
    }
    for (const [key] of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
    return 0;
  };
}

export function forwardedAddress(socket: string | undefined, forwarded: string | string[] | undefined,
  trust: (address: string) => boolean): string | undefined {
  const chain = (typeof forwarded === 'string' ? forwarded : forwarded?.join(',') ?? '').split(',').reverse();
  let address = socket;
  for (const hop of chain) {
    const candidate = hop.trim();
    if (!address || !trust(address) || !isIP(candidate)) break;
    address = candidate;
  }
  return address;
}

export function accountBudgetGroup(path: string): Group {
  switch (path) {
    case '/auth/register': return 'register';
    case '/auth/resend': return 'resend';
    case '/auth/login': return 'login';
    case '/auth/password-reset': return 'reset';
    case '/auth/verify':
    case '/auth/password-reset/confirm': return 'verify';
    default: return 'mutation';
  }
}

export function createRegistrationChallenge(origin: string, env: NodeJS.ProcessEnv = process.env) {
  const siteKey = env.RDO_TURNSTILE_SITE_KEY;
  const secret = env.RDO_TURNSTILE_SECRET;
  if (!siteKey || !secret) return undefined;
  const hostname = new URL(origin).hostname;
  return {
    siteKey,
    async verify(token: string): Promise<boolean> {
      const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret, response: token }),
        signal: AbortSignal.timeout(6000),
      });
      if (!result.ok) throw new Error('challenge_unavailable');
      const data = await result.json() as { success?: boolean; hostname?: string; action?: string; 'error-codes'?: string[] };
      if (data['error-codes']?.includes('internal-error')) throw new Error('challenge_unavailable');
      return data.success === true && data.hostname === hostname && data.action === 'registration';
    },
  };
}
