import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const STAGING_ORIGIN = 'https://staging.rdo-rpg.de';
export const INVITE_PATH = '/api/staging-gate/invite';
export const VERIFY_PATH = '/api/staging-gate/verify';
export const STAGING_COOKIE = '__Host-rdo_staging';
export const COOKIE_AGE_SECONDS = 7 * 24 * 60 * 60;

const lifetime = { invite: 30 * 60, cookie: COOKIE_AGE_SECONDS };
type Purpose = keyof typeof lifetime;
const tokenPattern = /^([A-Za-z0-9_-]{32})\.([0-9]{1,12})\.([A-Za-z0-9_-]{43})$/;

export function stagingKey(value: string | undefined, name: string): Buffer {
  const key = Buffer.from(value ?? '', 'base64');
  if (key.length !== 32 || key.toString('base64') !== value) {
    throw new Error(`${name} must be a base64-encoded 32-byte key.`);
  }
  return key;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function signature(payload: string, purpose: Purpose, key: Buffer): string {
  return createHmac('sha256', key)
    .update(`v1:${STAGING_ORIGIN}:${purpose}:${payload}`)
    .digest('base64url');
}

export function issueStagingToken(purpose: Purpose, key: Buffer): string {
  const payload = `${randomBytes(24).toString('base64url')}.${nowSeconds() + lifetime[purpose]}`;
  return `${payload}.${signature(payload, purpose, key)}`;
}

export function verifyStagingToken(token: unknown, purpose: Purpose, key: Buffer) {
  if (typeof token !== 'string') return undefined;
  const fields = tokenPattern.exec(token);
  if (!fields) return undefined;
  const [, id, expiry, mac] = fields;
  const expiresAt = Number(expiry);
  const now = nowSeconds();
  if (expiresAt <= now || expiresAt > now + lifetime[purpose]) return undefined;
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(signature(`${id}.${expiry}`, purpose, key)))) {
    return undefined;
  }
  return { id, expiresAt };
}
