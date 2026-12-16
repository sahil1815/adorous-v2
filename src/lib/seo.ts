import { Metadata } from 'next';
import { STORE_CONFIG } from '@/lib/storeConfig';

export interface BuildPageMetadataOptions {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  noindex?: boolean;
  canonicalPath?: string;
  type?: 'website' | 'article';
  absoluteTitle?: boolean;
  other?: Record<string, string>;
}

/**
 * Resolves any image path or external URL into a safe, non-HEIC absolute URL
 * suitable for Open Graph, Twitter cards, JSON-LD, sitemaps, and product feeds.
 */
export function resolveMetadataImageUrl(rawUrl?: string | null): string {
  if (!rawUrl || !rawUrl.trim()) {
    return STORE_CONFIG.defaultOgImage.url;
  }
  const trimmed = rawUrl.trim();
  const abs = trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? trimmed
    : `${STORE_CONFIG.siteUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;

  // Shopify HEIC images are transcoded cleanly via /api/media/image.jpg (valid image/jpeg, no .heic extension)
  if (abs.toLowerCase().includes('.heic')) {
    try {
      const parsed = new URL(abs);
      if (parsed.hostname.toLowerCase() === 'cdn.shopify.com') {
        const cleanShopify = `${parsed.origin}${parsed.pathname}${parsed.searchParams.get('v') ? `?v=${parsed.searchParams.get('v')}` : ''}`;
        return `${STORE_CONFIG.siteUrl}/api/media/image.jpg?u=${encodeURIComponent(cleanShopify)}`;
      }
    } catch {}
  }

  return abs;
}

export function buildPageMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  noindex = false,
  canonicalPath,
  type = 'website',
  absoluteTitle = false,
  other,
}: BuildPageMetadataOptions): Metadata {
  const cleanTitle = title.replace(/\s*\|\s*Adorous Fashion$/i, '').trim();
  const fullTitle = absoluteTitle ? title : `${cleanTitle} | ${STORE_CONFIG.brandName}`;
  const resolvedCanonicalPath = canonicalPath ?? path;
  const canonicalUrl = resolvedCanonicalPath === '/'
    ? STORE_CONFIG.siteUrl
    : `${STORE_CONFIG.siteUrl}${resolvedCanonicalPath.startsWith('/') ? '' : '/'}${resolvedCanonicalPath}`;
  const pageUrl = path === '/'
    ? STORE_CONFIG.siteUrl
    : `${STORE_CONFIG.siteUrl}${path.startsWith('/') ? '' : '/'}${path}`;

  const ogImageUrl = resolveMetadataImageUrl(image);
  const ogAlt = imageAlt || `${cleanTitle} — ${STORE_CONFIG.brandName}`;

  return {
    title: absoluteTitle ? { absolute: title } : cleanTitle,
    description,
    ...(noindex
      ? {
          robots: {
            index: false,
            follow: path === '/shop',
          },
          ...(canonicalPath ? { alternates: { canonical: canonicalUrl } } : {}),
        }
      : {
          alternates: {
            canonical: canonicalUrl,
          },
        }),
    openGraph: {
      title: fullTitle,
      description,
      url: pageUrl,
      siteName: STORE_CONFIG.brandName,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 675,
          alt: ogAlt,
        },
      ],
      locale: 'en_BD',
      type,
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
    ...(other ? { other } : {}),
  };
}
