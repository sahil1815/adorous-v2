/**
 * Rollback script for scripts/migrate_images_to_r2.ts.
 * Restores all original image URLs in the 7 Prisma tables (and optionally
 * src/data/products_catalogue.json if saved in the backup).
 *
 * Usage:
 *   npx tsx scripts/rollback_r2_image_migration.ts backups/pre-r2-image-migration-<ts>.json
 */
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

function loadEnvFile(envPath: string) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env'));

const prisma = new PrismaClient();
const CATALOGUE_JSON_PATH = path.resolve(process.cwd(), 'src/data/products_catalogue.json');

interface BackupFile {
  createdAt: string;
  tables: {
    Product?: Array<{ id: string; featuredImage: string }>;
    ProductGalleryImage?: Array<{ id: string; url: string }>;
    ProductColorway?: Array<{ id: string; image: string | null }>;
    OrderItem?: Array<{ id: string; productImage: string }>;
    LookbookLook?: Array<{ id: string; heroImage: string }>;
    LookbookSettings?: Array<{ id: string; homepageImage1: string; homepageImage2: string }>;
    CategoryHeroSettings?: Array<{ categorySlug: string; heroImage: string }>;
  };
  catalogueJsonBackup?: unknown;
}

async function main() {
  const backupArg = process.argv[2];
  if (!backupArg) {
    console.error('Usage: npx tsx scripts/rollback_r2_image_migration.ts <path-to-backup.json>');
    process.exitCode = 1;
    return;
  }

  const backupPath = path.resolve(process.cwd(), backupArg);
  if (!fs.existsSync(backupPath)) {
    console.error(`Backup file not found: ${backupPath}`);
    process.exitCode = 1;
    return;
  }

  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8')) as BackupFile;
  const t = backup.tables || {};
  const counts = {
    Product: 0,
    ProductGalleryImage: 0,
    ProductColorway: 0,
    OrderItem: 0,
    LookbookLook: 0,
    LookbookSettings: 0,
    CategoryHeroSettings: 0,
    catalogueJson: false,
  };

  for (const r of t.Product || []) {
    await prisma.product.update({
      where: { id: r.id },
      data: { featuredImage: r.featuredImage },
    });
    counts.Product += 1;
  }
  for (const r of t.ProductGalleryImage || []) {
    await prisma.productGalleryImage.update({
      where: { id: r.id },
      data: { url: r.url },
    });
    counts.ProductGalleryImage += 1;
  }
  for (const r of t.ProductColorway || []) {
    await prisma.productColorway.update({
      where: { id: r.id },
      data: { image: r.image },
    });
    counts.ProductColorway += 1;
  }
  for (const r of t.OrderItem || []) {
    await prisma.orderItem.update({
      where: { id: r.id },
      data: { productImage: r.productImage },
    });
    counts.OrderItem += 1;
  }
  for (const r of t.LookbookLook || []) {
    await prisma.lookbookLook.update({
      where: { id: r.id },
      data: { heroImage: r.heroImage },
    });
    counts.LookbookLook += 1;
  }
  for (const r of t.LookbookSettings || []) {
    await prisma.lookbookSettings.update({
      where: { id: r.id },
      data: {
        homepageImage1: r.homepageImage1,
        homepageImage2: r.homepageImage2,
      },
    });
    counts.LookbookSettings += 1;
  }
  for (const r of t.CategoryHeroSettings || []) {
    await prisma.categoryHeroSettings.update({
      where: { categorySlug: r.categorySlug },
      data: { heroImage: r.heroImage },
    });
    counts.CategoryHeroSettings += 1;
  }

  if (backup.catalogueJsonBackup) {
    fs.writeFileSync(
      CATALOGUE_JSON_PATH,
      `${JSON.stringify(backup.catalogueJsonBackup, null, 2)}\n`,
      'utf8'
    );
    counts.catalogueJson = true;
  }

  console.log(`Rollback complete from backup (${backup.createdAt}):`);
  console.log(counts);
}

main()
  .catch((err) => {
    console.error('Rollback failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
