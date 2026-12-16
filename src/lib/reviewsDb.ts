import { prisma } from '@/lib/db';

let reviewTablesVerified = false;

/**
 * Non-mutating check to verify whether the review tables exist in the database.
 * Does NOT execute DDL (CREATE TABLE) against the database so production schemas
 * remain strictly under explicit migration control (prisma/migrations/20261216110000_add_product_reviews/migration.sql).
 */
export async function ensureReviewTables(): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false;
  if (reviewTablesVerified) return true;

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM OrderReviewInvite LIMIT 1`);
    await prisma.$queryRawUnsafe(`SELECT 1 FROM ProductReview LIMIT 1`);
    reviewTablesVerified = true;
    return true;
  } catch {
    return false;
  }
}
