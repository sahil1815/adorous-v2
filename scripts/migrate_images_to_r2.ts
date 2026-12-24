/**
 * Reversible migration script: downloads unique Shopify & ImageKit images from
 * the database + src/data/products_catalogue.json, optimizes them to JPEG via
 * sharp (converting .heic files once and for all), uploads to Cloudflare R2
 * (Standard free tier), verifies every public URL returns HTTP 200 image/jpeg,
 * and ONLY THEN updates MySQL and products_catalogue.json.
 *
 * Usage:
 *   npx tsx scripts/migrate_images_to_r2.ts            # safe dry-run (default)
 *   npx tsx scripts/migrate_images_to_r2.ts --apply    # upload + verify + swap URLs
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { PrismaClient } from '@prisma/client';
import { getR2Config, getR2PublicUrl, isR2Configured, r2HeadObject, r2PutObject } from '../src/lib/r2Storage';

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
const SOURCE_HOSTS = new Map<string, 'shopify' | 'imagekit'>([
  ['cdn.shopify.com', 'shopify'],
  ['ik.imagekit.io', 'imagekit'],
]);
const CATALOGUE_JSON_PATH = path.resolve(process.cwd(), 'src/data/products_catalogue.json');

function getSourceHostTag(rawUrl?: string | null): 'shopify' | 'imagekit' | null {
  if (!rawUrl || !rawUrl.startsWith('http')) return null;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return SOURCE_HOSTS.get(host) ?? null;
  } catch {
    return null;
  }
}

function buildR2KeyForUrl(rawUrl: string): string {
  const tag = getSourceHostTag(rawUrl) ?? 'external';
  const parsed = new URL(rawUrl);
  const rawBase = decodeURIComponent(path.posix.basename(parsed.pathname) || 'image');
  const withoutExt = rawBase.replace(/\.[^.]+$/, '');
  const sanitized = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'image';
  const shortHash = createHash('sha1').update(rawUrl).digest('hex').slice(0, 8);
  return `migrated/${tag}/${sanitized}-${shortHash}.jpg`;
}

function collectUrlsFromJson(node: unknown, out: Set<string>) {
  if (typeof node === 'string') {
    if (getSourceHostTag(node)) out.add(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectUrlsFromJson(item, out);
    return;
  }
  if (node && typeof node === 'object') {
    for (const v of Object.values(node)) collectUrlsFromJson(v, out);
  }
}

function replaceUrlsInJson<T>(node: T, urlMap: Map<string, string>): T {
  if (typeof node === 'string') {
    return (urlMap.get(node) ?? node) as unknown as T;
  }
  if (Array.isArray(node)) {
    return node.map((item) => replaceUrlsInJson(item, urlMap)) as unknown as T;
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = replaceUrlsInJson(v, urlMap);
    }
    return out as T;
  }
  return node;
}

async function verifyPublicUrl(url: string): Promise<{ ok: boolean; status: number; contentType: string }> {
  try {
    const headRes = await fetch(url, { method: 'HEAD' });
    const headType = (headRes.headers.get('content-type') || '').toLowerCase();
    if (headRes.ok && headType.includes('image/jpeg')) {
      return { ok: true, status: headRes.status, contentType: headType };
    }
  } catch {
    // Fall back to GET below
  }

  try {
    const getRes = await fetch(url, { method: 'GET' });
    const getType = (getRes.headers.get('content-type') || '').toLowerCase();
    if (getRes.body) {
      await getRes.body.cancel().catch(() => {});
    }
    return {
      ok: getRes.ok && getType.includes('image/jpeg'),
      status: getRes.status,
      contentType: getType,
    };
  } catch {
    return { ok: false, status: 0, contentType: '' };
  }
}

async function main() {
  const applyMode = process.argv.includes('--apply');
  const r2Config = getR2Config();

  console.log(`Mode: ${applyMode ? 'APPLY (upload + verify + update DB)' : 'DRY RUN (read-only)'}`);
  console.log(`Target R2 bucket: ${r2Config.bucketName} -> ${r2Config.publicUrl}`);

  const [products, gallery, colorways, orderItems, looks, lbSettings, catHeroes] =
    await Promise.all([
      prisma.product.findMany({ select: { id: true, featuredImage: true } }),
      prisma.productGalleryImage.findMany({ select: { id: true, url: true } }),
      prisma.productColorway.findMany({ select: { id: true, image: true } }),
      prisma.orderItem.findMany({ select: { id: true, productImage: true } }),
      prisma.lookbookLook.findMany({ select: { id: true, heroImage: true } }),
      prisma.lookbookSettings.findMany({
        select: { id: true, homepageImage1: true, homepageImage2: true },
      }),
      prisma.categoryHeroSettings.findMany({
        select: { categorySlug: true, heroImage: true },
      }),
    ]);

  const rawCatalogueJson = fs.existsSync(CATALOGUE_JSON_PATH)
    ? JSON.parse(fs.readFileSync(CATALOGUE_JSON_PATH, 'utf8'))
    : null;

  const uniqueUrls = new Set<string>();
  const countMatches = (urls: Array<string | null | undefined>) => {
    let count = 0;
    for (const u of urls) {
      if (u && getSourceHostTag(u)) {
        count += 1;
        uniqueUrls.add(u);
      }
    }
    return count;
  };

  const tableCounts = {
    Product: countMatches(products.map((r) => r.featuredImage)),
    ProductGalleryImage: countMatches(gallery.map((r) => r.url)),
    ProductColorway: countMatches(colorways.map((r) => r.image)),
    OrderItem: countMatches(orderItems.map((r) => r.productImage)),
    LookbookLook: countMatches(looks.map((r) => r.heroImage)),
    LookbookSettings: countMatches(
      lbSettings.flatMap((r) => [r.homepageImage1, r.homepageImage2])
    ),
    CategoryHeroSettings: countMatches(catHeroes.map((r) => r.heroImage)),
  };

  const jsonBeforeCount = uniqueUrls.size;
  if (rawCatalogueJson) {
    collectUrlsFromJson(rawCatalogueJson, uniqueUrls);
  }
  const jsonOnlyNew = uniqueUrls.size - jsonBeforeCount;

  const sortedUrls = Array.from(uniqueUrls).sort();
  let shopifyCount = 0;
  let imagekitCount = 0;
  let heicCount = 0;
  const urlToKey = new Map<string, string>();
  const urlToNewUrl = new Map<string, string>();

  for (const url of sortedUrls) {
    const tag = getSourceHostTag(url);
    if (tag === 'shopify') shopifyCount += 1;
    if (tag === 'imagekit') imagekitCount += 1;
    if (url.toLowerCase().includes('.heic')) heicCount += 1;
    const key = buildR2KeyForUrl(url);
    urlToKey.set(url, key);
    urlToNewUrl.set(url, getR2PublicUrl(key));
  }

  console.log('\nMatching DB row references per table:');
  console.table(tableCounts);
  console.log(
    `Unique external URLs: ${sortedUrls.length} (Shopify: ${shopifyCount}, ImageKit: ${imagekitCount}, HEIC: ${heicCount}, extra from products_catalogue.json only: ${jsonOnlyNew})`
  );

  console.log('\nSample target R2 mappings:');
  for (const sample of sortedUrls.slice(0, 6)) {
    console.log(`  ${sample}\n    -> ${urlToNewUrl.get(sample)}`);
  }

  if (!applyMode) {
    console.log('\nDry run complete. No files uploaded and no database rows modified.');
    console.log('Re-run with --apply after setting R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY in .env.');
    return;
  }

  if (!isR2Configured()) {
    console.error(
      '\nERROR: Missing R2 credentials. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY in .env first.'
    );
    process.exitCode = 1;
    return;
  }

  // 1. Write full reversible backup before uploading or changing DB
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, `pre-r2-image-migration-${timestamp}.json`);
  const backupPayload = {
    createdAt: new Date().toISOString(),
    bucketName: r2Config.bucketName,
    publicUrl: r2Config.publicUrl,
    urlMap: Object.fromEntries(urlToNewUrl.entries()),
    tables: {
      Product: products.filter((r) => Boolean(getSourceHostTag(r.featuredImage))),
      ProductGalleryImage: gallery.filter((r) => Boolean(getSourceHostTag(r.url))),
      ProductColorway: colorways.filter((r) => Boolean(getSourceHostTag(r.image))),
      OrderItem: orderItems.filter((r) => Boolean(getSourceHostTag(r.productImage))),
      LookbookLook: looks.filter((r) => Boolean(getSourceHostTag(r.heroImage))),
      LookbookSettings: lbSettings.filter(
        (r) => Boolean(getSourceHostTag(r.homepageImage1) || getSourceHostTag(r.homepageImage2))
      ),
      CategoryHeroSettings: catHeroes.filter((r) => Boolean(getSourceHostTag(r.heroImage))),
    },
    catalogueJsonBackup: rawCatalogueJson,
  };
  fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2), 'utf8');
  console.log(`\nBackup saved: ${backupPath}`);

  // 2. Download, optimize with sharp, and upload to R2 (idempotent via HEAD)
  let uploaded = 0;
  let skipped = 0;
  let totalBytes = 0;

  for (let i = 0; i < sortedUrls.length; i += 1) {
    const srcUrl = sortedUrls[i];
    const key = urlToKey.get(srcUrl)!;
    const exists = await r2HeadObject(key);
    if (exists) {
      skipped += 1;
      console.log(`[${i + 1}/${sortedUrls.length}] SKIP (exists): ${key}`);
      continue;
    }

    const res = await fetch(srcUrl, {
      headers: { Accept: 'image/*,*/*' },
    });
    if (!res.ok) {
      throw new Error(`Failed to download ${srcUrl} (HTTP ${res.status})`);
    }
    const rawBuf = Buffer.from(await res.arrayBuffer());
    const optimized = await sharp(rawBuf)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();

    await r2PutObject({
      key,
      body: optimized,
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    uploaded += 1;
    totalBytes += optimized.byteLength;
    console.log(
      `[${i + 1}/${sortedUrls.length}] UPLOADED (${Math.round(optimized.byteLength / 1024)} KB): ${key}`
    );
  }

  // 3. Mandatory pre-DB live verification gate
  console.log('\nVerifying EVERY mapped public R2 URL returns HTTP 200 image/jpeg...');
  const failures: Array<{ url: string; status: number; contentType: string }> = [];
  for (let i = 0; i < sortedUrls.length; i += 1) {
    const newUrl = urlToNewUrl.get(sortedUrls[i])!;
    const check = await verifyPublicUrl(newUrl);
    if (!check.ok) {
      failures.push({ url: newUrl, status: check.status, contentType: check.contentType });
    }
  }

  if (failures.length > 0) {
    console.error(`\nABORTING BEFORE DB UPDATE: ${failures.length} URL(s) failed live verification:`);
    for (const f of failures.slice(0, 15)) {
      console.error(`  ${f.url} -> status=${f.status} content-type=${f.contentType}`);
    }
    console.error('Database and products_catalogue.json were NOT modified.');
    process.exitCode = 1;
    return;
  }
  console.log(`All ${sortedUrls.length} R2 URLs verified live (HTTP 200 image/jpeg).`);

  // 4. Swap URLs across all 7 Prisma tables + src/data/products_catalogue.json
  let dbUpdates = 0;
  for (const r of products) {
    const next = urlToNewUrl.get(r.featuredImage);
    if (next && next !== r.featuredImage) {
      await prisma.product.update({ where: { id: r.id }, data: { featuredImage: next } });
      dbUpdates += 1;
    }
  }
  for (const r of gallery) {
    const next = urlToNewUrl.get(r.url);
    if (next && next !== r.url) {
      await prisma.productGalleryImage.update({ where: { id: r.id }, data: { url: next } });
      dbUpdates += 1;
    }
  }
  for (const r of colorways) {
    if (!r.image) continue;
    const next = urlToNewUrl.get(r.image);
    if (next && next !== r.image) {
      await prisma.productColorway.update({ where: { id: r.id }, data: { image: next } });
      dbUpdates += 1;
    }
  }
  for (const r of orderItems) {
    const next = urlToNewUrl.get(r.productImage);
    if (next && next !== r.productImage) {
      await prisma.orderItem.update({ where: { id: r.id }, data: { productImage: next } });
      dbUpdates += 1;
    }
  }
  for (const r of looks) {
    const next = urlToNewUrl.get(r.heroImage);
    if (next && next !== r.heroImage) {
      await prisma.lookbookLook.update({ where: { id: r.id }, data: { heroImage: next } });
      dbUpdates += 1;
    }
  }
  for (const r of lbSettings) {
    const next1 = urlToNewUrl.get(r.homepageImage1);
    const next2 = urlToNewUrl.get(r.homepageImage2);
    if (next1 || next2) {
      await prisma.lookbookSettings.update({
        where: { id: r.id },
        data: {
          ...(next1 ? { homepageImage1: next1 } : {}),
          ...(next2 ? { homepageImage2: next2 } : {}),
        },
      });
      dbUpdates += 1;
    }
  }
  for (const r of catHeroes) {
    const next = urlToNewUrl.get(r.heroImage);
    if (next && next !== r.heroImage) {
      await prisma.categoryHeroSettings.update({
        where: { categorySlug: r.categorySlug },
        data: { heroImage: next },
      });
      dbUpdates += 1;
    }
  }

  if (rawCatalogueJson) {
    const updatedCatalogue = replaceUrlsInJson(rawCatalogueJson, urlToNewUrl);
    fs.writeFileSync(
      CATALOGUE_JSON_PATH,
      `${JSON.stringify(updatedCatalogue, null, 2)}\n`,
      'utf8'
    );
  }

  const uploadedMb = totalBytes / (1024 * 1024);
  console.log('\n=== MIGRATION COMPLETE ===');
  console.log(`Uploaded: ${uploaded} objects (${uploadedMb.toFixed(2)} MB / 10,240 MB free tier)`);
  console.log(`Skipped (already in R2): ${skipped}`);
  console.log(`Class A writes used: ${uploaded} / 1,000,000 monthly free tier`);
  console.log(`Database rows updated: ${dbUpdates}`);
  console.log(`Rollback command: npx tsx scripts/rollback_r2_image_migration.ts "${backupPath}"`);
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
