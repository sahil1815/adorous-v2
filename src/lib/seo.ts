import { Metadata } from 'next';
import { STORE_CONFIG } from '@/lib/storeConfig';
import { getSeoSafeImageUrl } from '@/lib/imageOptimization';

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
  return getSeoSafeImageUrl(rawUrl, STORE_CONFIG.siteUrl);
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
