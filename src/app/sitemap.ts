import { MetadataRoute } from 'next';
import { PRODUCTS, CATEGORIES } from '@/data/catalogue';
import { prisma } from '@/lib/db';

const BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://adorousfashion.store').replace(/\/$/, '');
const STATIC_LASTMOD = '2026-12-01T00:00:00.000Z';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static core brand pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/shop`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/pricing`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/lookbook`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/gifting`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/size-fit`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/delivery-payment`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/returns-exchange`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/faq`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/track-order`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/terms`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];

  // Dynamic product detail pages (from authoritative database with static catalogue fallback)
  let productPages: MetadataRoute.Sitemap = [];
  const categoryLastModMap = new Map<string, string>();
  try {
    const dbProducts = await prisma.product.findMany({
      where: { isHidden: false },
      select: {
        slug: true,
        category: true,
        updatedAt: true,
      },
    });

    if (dbProducts && dbProducts.length > 0) {
      productPages = dbProducts.map((prod) => {
        const modIso = prod.updatedAt ? prod.updatedAt.toISOString() : STATIC_LASTMOD;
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
        };
      });
    } else {
      productPages = PRODUCTS.filter((p) => !p.isHidden).map((prod) => ({
        url: `${BASE_URL}/${prod.category}/${prod.slug}`,
        lastModified: STATIC_LASTMOD,
        changeFrequency: 'weekly',
        priority: 0.8,
      }));
    }
  } catch (error) {
    console.warn('[sitemap.ts] Database query failed, falling back to static catalogue:', error);
    productPages = PRODUCTS.filter((p) => !p.isHidden).map((prod) => ({
      url: `${BASE_URL}/${prod.category}/${prod.slug}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));
  }

  // Dynamic category landing pages
  const categoryPages: MetadataRoute.Sitemap = CATEGORIES.map((cat) => ({
    url: `${BASE_URL}/${cat.slug}`,
    lastModified: categoryLastModMap.get(cat.slug.toLowerCase()) || STATIC_LASTMOD,
    changeFrequency: 'daily',
    priority: 0.85,
  }));

  return [...staticPages, ...categoryPages, ...productPages];
}
