import { prisma } from '@/lib/db';

let reviewTablesVerified: boolean | null = null;
let lastNegativeCheckAt = 0;
const NEGATIVE_CACHE_MS = 60_000;

/**
 * Non-mutating check to verify whether the review tables exist in the database.
 * Queries information_schema instead of touching the table directly so missing
 * tables never trigger noisy Prisma error logs before the migration is applied.
 */
export async function ensureReviewTables(): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false;
  if (reviewTablesVerified === true) return true;
  if (reviewTablesVerified === false && Date.now() - lastNegativeCheckAt < NEGATIVE_CACHE_MS) {
    return false;
  }

  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ cnt: bigint | number }>>(
      `SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('OrderReviewInvite', 'ProductReview')`
    );
    const exists = Number(rows?.[0]?.cnt ?? 0) >= 2;
    reviewTablesVerified = exists;
    if (!exists) {
      lastNegativeCheckAt = Date.now();
    }
    return exists;
  } catch {
    reviewTablesVerified = false;
    lastNegativeCheckAt = Date.now();
    return false;
  }
}
