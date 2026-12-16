import { prisma } from '@/lib/db';

let reviewTablesChecked = false;

/**
 * Checks whether the review tables exist in the database and safely creates them
 * if missing (MySQL/PostgreSQL), matching the idempotent runtime pattern used
 * elsewhere in the codebase. Never alters existing tables.
 */
export async function ensureReviewTables(): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false;
  if (reviewTablesChecked) return true;

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM OrderReviewInvite LIMIT 1`);
    await prisma.$queryRawUnsafe(`SELECT 1 FROM ProductReview LIMIT 1`);
    reviewTablesChecked = true;
    return true;
  } catch {
    // Attempt additive creation only for the two new review tables
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`OrderReviewInvite\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`orderId\` VARCHAR(191) NOT NULL,
          \`token\` VARCHAR(191) NOT NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          UNIQUE INDEX \`OrderReviewInvite_orderId_key\` (\`orderId\`),
          UNIQUE INDEX \`OrderReviewInvite_token_key\` (\`token\`),
          PRIMARY KEY (\`id\`),
          CONSTRAINT \`OrderReviewInvite_orderId_fkey\`
            FOREIGN KEY (\`orderId\`) REFERENCES \`Order\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `);
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`ProductReview\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`orderId\` VARCHAR(191) NOT NULL,
          \`orderItemId\` VARCHAR(191) NOT NULL,
          \`productId\` VARCHAR(191) NOT NULL,
          \`customerName\` VARCHAR(191) NOT NULL,
          \`colorwayName\` VARCHAR(191) NULL,
          \`rating\` INTEGER NOT NULL,
          \`comment\` TEXT NOT NULL,
          \`status\` VARCHAR(191) NOT NULL DEFAULT 'pending',
          \`moderationNote\` TEXT NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`moderatedAt\` DATETIME(3) NULL,
          UNIQUE INDEX \`ProductReview_orderItemId_key\` (\`orderItemId\`),
          INDEX \`ProductReview_productId_status_createdAt_idx\` (\`productId\`, \`status\`, \`createdAt\`),
          INDEX \`ProductReview_orderId_idx\` (\`orderId\`),
          INDEX \`ProductReview_status_createdAt_idx\` (\`status\`, \`createdAt\`),
          PRIMARY KEY (\`id\`),
          CONSTRAINT \`ProductReview_orderId_fkey\`
            FOREIGN KEY (\`orderId\`) REFERENCES \`Order\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT \`ProductReview_productId_fkey\`
            FOREIGN KEY (\`productId\`) REFERENCES \`Product\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `);
      reviewTablesChecked = true;
      return true;
    } catch {
      return false;
    }
  }
}
