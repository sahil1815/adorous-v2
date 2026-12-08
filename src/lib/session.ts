import { SignJWT, jwtVerify } from 'jose';

const ADMIN_TOKEN_AUDIENCE = 'adorous-admin';

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

/**
 * Resolves a 256-bit signing key for Admin JWT sessions:
 * 1. Prefers dedicated JWT_SECRET (>= 16 chars) when configured.
 * 2. If JWT_SECRET has not been added to the host panel yet, derives a 256-bit key
 *    cryptographically from private server-only env vars (ADMIN_PIN + DATABASE_URL),
 *    never from any hardcoded string in source code.
 * 3. Fails closed (returns null) if no private server secrets exist.
 */
async function getAdminSecretKey(): Promise<Uint8Array | null> {
  const explicitSecret = (process.env.JWT_SECRET || '').trim();
  if (explicitSecret.length >= 16) {
    return sha256Bytes(`adorous-admin-v1:${explicitSecret}`);
  }

  const adminPin = (process.env.ADMIN_PIN || '').trim();
  const dbUrl = (process.env.DATABASE_URL || process.env.DATABASE_URL_POOLED || '').trim();
  if (!adminPin && !dbUrl) {
    return null;
  }

  const adminUser = (process.env.ADMIN_USER || '').trim().toLowerCase();
  return sha256Bytes(`adorous-admin-derived-v1:${adminUser}:${adminPin}:${dbUrl}`);
}

export async function encrypt(payload: Record<string, unknown>) {
  const encodedKey = await getAdminSecretKey();
  if (!encodedKey) {
    throw new Error('Server configuration error: JWT_SECRET (or ADMIN_PIN) is not configured on the server.');
  }

  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(ADMIN_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(encodedKey);
}

export async function decrypt(session: string | undefined = '') {
  if (!session) return null;
  const encodedKey = await getAdminSecretKey();
  if (!encodedKey) return null;

  try {
    const { payload } = await jwtVerify(session, encodedKey, {
      algorithms: ['HS256'],
      audience: ADMIN_TOKEN_AUDIENCE,
    });
    if (!payload || payload.role !== 'Atelier Director') {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
