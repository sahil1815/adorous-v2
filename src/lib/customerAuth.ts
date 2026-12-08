import { cookies } from 'next/headers';
import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';

const CUSTOMER_COOKIE_NAME = 'adorous_customer_token';
const CUSTOMER_TOKEN_AUDIENCE = 'adorous-customer';

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

async function getCustomerSecretKey(): Promise<Uint8Array | null> {
  const explicitSecret = (process.env.CUSTOMER_JWT_SECRET || process.env.JWT_SECRET || '').trim();
  if (explicitSecret.length >= 16) {
    return sha256Bytes(`adorous-customer-v1:${explicitSecret}`);
  }

  const dbUrl = (process.env.DATABASE_URL || process.env.DATABASE_URL_POOLED || '').trim();
  const adminPin = (process.env.ADMIN_PIN || '').trim();
  if (!dbUrl && !adminPin) {
    return null;
  }

  return sha256Bytes(`adorous-customer-derived-v1:${dbUrl}:${adminPin}`);
}

export interface CustomerTokenPayload {
  sub: string; // CustomerUser ID
  phone?: string | null;
  name: string;
  email?: string | null;
}

// ── Password Hashing using Node.js crypto scrypt ──
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

export function verifyPassword(password: string, combinedHash: string): boolean {
  try {
    const [salt, key] = combinedHash.split(':');
    if (!salt || !key) return false;
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

// ── Customer JWT Session ──
export async function signCustomerToken(payload: CustomerTokenPayload): Promise<string> {
  const encodedKey = await getCustomerSecretKey();
  if (!encodedKey) {
    throw new Error('Server configuration error: CUSTOMER_JWT_SECRET (or JWT_SECRET) is not configured on the server.');
  }

  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(CUSTOMER_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(encodedKey);
}

export async function verifyCustomerToken(token: string): Promise<CustomerTokenPayload | null> {
  if (!token) return null;
  const encodedKey = await getCustomerSecretKey();
  if (!encodedKey) return null;

  try {
    const { payload } = await jwtVerify(token, encodedKey, {
      algorithms: ['HS256'],
      audience: CUSTOMER_TOKEN_AUDIENCE,
    });
    if (!payload || !payload.sub || typeof payload.sub !== 'string') return null;
    return {
      sub: payload.sub,
      phone: (payload.phone as string) || '',
      name: (payload.name as string) || '',
      email: (payload.email as string) || null,
    };
  } catch {
    return null;
  }
}

// ── Cookie Helpers ──
export async function setCustomerSessionCookie(token: string) {
  try {
    const cookieStore = await cookies();
    cookieStore.set(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: '/',
    });
  } catch (err) {
    // Outside active Next.js request context (e.g. testing)
  }
}

export async function clearCustomerSessionCookie() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(CUSTOMER_COOKIE_NAME);
  } catch (err) {
    // Outside active Next.js request context
  }
}

export async function getCustomerSessionFromCookie(): Promise<CustomerTokenPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifyCustomerToken(token);
  } catch {
    return null;
  }
}
