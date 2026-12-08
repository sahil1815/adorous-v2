import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function sanitizeDbUrl(url: string): string {
  // Fix unencoded '@' characters inside the password part of the URL
  // e.g., postgresql://user:pass@word@host:port/db -> postgresql://user:pass%40word@host:port/db
  const match = url.match(/^((?:postgres(?:ql)?|mysql):\/\/[^:]+:)(.*)@([^@]+)$/);
  if (match) {
    const [, prefix, rawPassword, hostAndRest] = match;
    const encodedPassword = rawPassword.replace(/@/g, '%40');
    return `${prefix}${encodedPassword}@${hostAndRest}`;
  }
  return url;
}

/**
 * Normalizes connection string:
 * - PostgreSQL: configures connection_limit & pool_timeout, sets pgbouncer=true on transaction pooler.
 * - MySQL: configures healthy connection limits and timeouts for serverless / persistent instances.
 */
function getDatasourceUrl(): string | undefined {
  let rawUrl = process.env.DATABASE_URL;
  const pooledUrl = process.env.DATABASE_URL_POOLED;

  // Only prioritize DATABASE_URL_POOLED if it matches the active database protocol
  if (pooledUrl) {
    if (rawUrl) {
      const isRawMysql = rawUrl.startsWith('mysql');
      const isPooledMysql = pooledUrl.startsWith('mysql');
      if (isRawMysql === isPooledMysql) {
        rawUrl = pooledUrl;
      }
    } else {
      rawUrl = pooledUrl;
    }
  }

  if (!rawUrl) return undefined;

  try {
    const cleanUrl = sanitizeDbUrl(rawUrl);
    const parsed = new URL(cleanUrl);

    if (parsed.protocol.startsWith('postgres')) {
      parsed.searchParams.set('connection_limit', '1');
      parsed.searchParams.set('pool_timeout', '30');

      if (parsed.port === '6543') {
        parsed.searchParams.set('pgbouncer', 'true');
      } else if (parsed.port === '5432') {
        parsed.searchParams.delete('pgbouncer');
      }
    } else if (parsed.protocol.startsWith('mysql')) {
      // Keep pool compact on Hostinger MySQL (wait_timeout=20s, max_user_connections=75 across workers)
      if (!parsed.searchParams.has('connection_limit')) {
        parsed.searchParams.set('connection_limit', '5');
      }
      if (!parsed.searchParams.has('connect_timeout')) {
        parsed.searchParams.set('connect_timeout', '15');
      }
      if (!parsed.searchParams.has('pool_timeout')) {
        parsed.searchParams.set('pool_timeout', '20');
      }
      if (!parsed.searchParams.has('socket_timeout')) {
        parsed.searchParams.set('socket_timeout', '20');
      }
    }

    return parsed.toString();
  } catch {
    return sanitizeDbUrl(rawUrl);
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: getDatasourceUrl(),
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

// Always store on globalThis so all Next.js server chunks/Server Actions share the singleton
globalForPrisma.prisma = prisma;
