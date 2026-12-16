import fs from 'fs';
import path from 'path';
import { MetadataRoute } from 'next';
import { PRODUCTS, CATEGORIES } from '@/data/catalogue';
import { prisma } from '@/lib/db';
import { STORE_CONFIG } from '@/lib/storeConfig';
import { getSeoSafeImageUrl } from '@/lib/imageOptimization';

const BASE_URL = STORE_CONFIG.siteUrl;
const FALLBACK_LASTMOD = '2026-12-16T00:00:00.000Z';

function getFileLastMod(relFilePath: string): string {
  try {
    const stat = fs.statSync(path.join(process.cwd(), relFilePath));
    return stat.mtime.toISOString();
  } catch {
    return FALLBACK_LASTMOD;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static indexable pages only (no /track-order, /account, /checkout, /order-success, or filtered URLs)
  const staticSpecs: Array<{
    route: string;
    file: string;
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
    priority: number;
  }> = [
    { route: '', file: 'src/app/page.tsx', changeFrequency: 'daily', priority: 1.0 },
    { route: '/shop', file: 'src/app/shop/page.tsx', changeFrequency: 'daily', priority: 0.9 },
    { route: '/pricing', file: 'src/app/pricing/page.tsx', changeFrequency: 'daily', priority: 0.9 },
    { route: '/lookbook', file: 'src/app/lookbook/page.tsx', changeFrequency: 'weekly', priority: 0.8 },
    { route: '/gifting', file: 'src/app/gifting/page.tsx', changeFrequency: 'weekly', priority: 0.8 },
    { route: '/about', file: 'src/app/about/page.tsx', changeFrequency: 'monthly', priority: 0.7 },
    { route: '/size-fit', file: 'src/app/size-fit/page.tsx', changeFrequency: 'monthly', priority: 0.7 },
    { route: '/delivery-payment', file: 'src/app/delivery-payment/page.tsx', changeFrequency: 'monthly', priority: 0.6 },
    { route: '/returns-exchange', file: 'src/app/returns-exchange/page.tsx', changeFrequency: 'monthly', priority: 0.6 },
    { route: '/faq', file: 'src/app/faq/page.tsx', changeFrequency: 'weekly', priority: 0.7 },
    { route: '/contact', file: 'src/app/contact/page.tsx', changeFrequency: 'monthly', priority: 0.6 },
    { route: '/terms', file: 'src/app/terms/page.tsx', changeFrequency: 'monthly', priority: 0.4 },
    { route: '/privacy', file: 'src/app/privacy/page.tsx', changeFrequency: 'monthly', priority: 0.4 },
  ];

  const staticPages: MetadataRoute.Sitemap = staticSpecs.map((item) => ({
    url: `${BASE_URL}${item.route}`,
    lastModified: getFileLastMod(item.file),
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  // Dynamic product detail pages + images (from DB with static catalogue fallback)
  let productPages: MetadataRoute.Sitemap = [];
  const categoryLastModMap = new Map<string, string>();

  try {
    const dbProducts = await prisma.product.findMany({
      where: { isHidden: false },
      select: {
        slug: true,
        category: true,
        featuredImage: true,
        updatedAt: true,
      },
    });

    if (dbProducts && dbProducts.length > 0) {
      productPages = dbProducts.map((prod) => {
        const modIso = prod.updatedAt ? prod.updatedAt.toISOString() : FALLBACK_LASTMOD;
        const catKey = prod.category.toLowerCase();
        const prevMod = categoryLastModMap.get(catKey);
        if (!prevMod || modIso > prevMod) {
          categoryLastModMap.set(catKey, modIso);
        }
        return {
          url: `${BASE_URL}/${prod.category}/${prod.slug}`,
          lastModified: modIso,
          changeFrequency: 'weekly',
          priority: 0.8,
          images: [getSeoSafeImageUrl(prod.featuredImage, BASE_URL)],
        };
      });
    } else {
      productPages = PRODUCTS.filter((p) => !p.isHidden).map((prod) => ({
        url: `${BASE_URL}/${prod.category}/${prod.slug}`,
        lastModified: FALLBACK_LASTMOD,
        changeFrequency: 'weekly',
        priority: 0.8,
        images: [getSeoSafeImageUrl(prod.featuredImage, BASE_URL)],
      }));
    }
  } catch (error) {
    console.warn('[sitemap.ts] Database query failed, falling back to static catalogue:', error);
    productPages = PRODUCTS.filter((p) => !p.isHidden).map((prod) => ({
      url: `${BASE_URL}/${prod.category}/${prod.slug}`,
      lastModified: FALLBACK_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.8,
      images: [getSeoSafeImageUrl(prod.featuredImage, BASE_URL)],
    }));
  }

  // Dynamic category landing pages
  const categoryPages: MetadataRoute.Sitemap = CATEGORIES.map((cat) => ({
    url: `${BASE_URL}/${cat.slug}`,
    lastModified: categoryLastModMap.get(cat.slug.toLowerCase()) || FALLBACK_LASTMOD,
    changeFrequency: 'daily',
    priority: 0.85,
  }));

  // Active curated collection pages
  let collectionPages: MetadataRoute.Sitemap = [];
  try {
    const activeCollections = await prisma.landingPage.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
    });
    collectionPages = activeCollections.map((col) => ({
      url: `${BASE_URL}/collections/${col.slug}`,
      lastModified: col.updatedAt ? col.updatedAt.toISOString() : FALLBACK_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.75,
    }));
  } catch {}

  return [...staticPages, ...categoryPages, ...collectionPages, ...productPages];
}
