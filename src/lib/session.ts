import { SignJWT, jwtVerify } from 'jose';

const ADMIN_TOKEN_AUDIENCE = 'adorous-admin';

function getAdminSecretKey(): Uint8Array | null {
  const rawSecret = process.env.JWT_SECRET?.trim();
  if (!rawSecret || rawSecret.length < 32) {
    return null;
  }
  return new TextEncoder().encode(`admin:${rawSecret}`);
}

export async function encrypt(payload: Record<string, unknown>) {
  const encodedKey = getAdminSecretKey();
  if (!encodedKey) {
    throw new Error('Server configuration error: JWT_SECRET must be set and at least 32 characters long.');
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
  const encodedKey = getAdminSecretKey();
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
