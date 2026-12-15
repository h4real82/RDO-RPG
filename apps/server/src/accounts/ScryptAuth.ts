import { scrypt, randomBytes, timingSafeEqual, ScryptOptions } from 'node:crypto';

const SCRYPT_KEYLEN = 64;
// Deliberately never matches a real account credential; uses the same work factor.
export const ABSENT_ACCOUNT_HASH = `scrypt:${'0'.repeat(32)}:${'0'.repeat(SCRYPT_KEYLEN * 2)}`;
const SCRYPT_OPTIONS: ScryptOptions = {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 32 * 1024 * 1024
};

function runScrypt(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey as Buffer);
    });
  });
}

/**
 * Hashes a plaintext password using Scrypt with a cryptographically secure random salt.
 * Result format: `scrypt:<salt-hex>:<derived-key-hex>`
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Invalid password provided for hashing');
  }
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await runScrypt(password, salt);
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored Scrypt hash using constant-time comparison.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const salt = parts[1];
  const expectedKey = Buffer.from(parts[2], 'hex');
  if (expectedKey.length !== SCRYPT_KEYLEN) {
    return false;
  }

  try {
    const derivedKey = await runScrypt(password, salt);
    return timingSafeEqual(expectedKey, derivedKey);
  } catch {
    return false;
  }
}
