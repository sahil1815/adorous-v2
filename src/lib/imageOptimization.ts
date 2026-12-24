import { STORE_CONFIG } from '@/lib/storeConfig';

const ALLOWED_REMOTE_HOSTS = new Set([
  'media.adorousfashion.store',
  'ik.imagekit.io',
  'imagekit.io',
  'res.cloudinary.com',
  'cdn.shopify.com',
  'i.imgur.com',
  'images.unsplash.com',
  'lh3.googleusercontent.com',
]);

function getConfiguredR2Host(): string | null {
  const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  if (!raw) return null;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Returns true if the image source can be safely served through next/image
 * (relative non-API local path or one of the remotePatterns configured in next.config.mjs).
 */
export function canUseNextImage(src?: string | null): boolean {
  if (!src || src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/api/')) {
    return false;
  }
  if (src.startsWith('/')) {
    return true;
  }
  try {
    const { protocol, hostname } = new URL(src);
    if (protocol !== 'https:') return false;
    const host = hostname.toLowerCase();
    const r2Host = getConfiguredR2Host();
    return (
      ALLOWED_REMOTE_HOSTS.has(host) ||
      (r2Host !== null && host === r2Host) ||
      host.endsWith('.supabase.co')
    );
  } catch {
    return false;
  }
}

function encodeBase64Url(input: string): string {
  // Works identically in Node.js (SSR) and Browser (Client Components)
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8').toString('base64url');
  }
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Converts a relative or .heic Shopify URL into an SEO-safe, non-HEIC absolute URL
 * (JPEG/PNG/WebP/AVIF) suitable for Open Graph, JSON-LD, sitemaps, and product feeds.
 */
export function getSeoSafeImageUrl(rawUrl?: string | null, baseUrl: string = STORE_CONFIG.siteUrl): string {
  if (!rawUrl || !rawUrl.trim()) {
    return STORE_CONFIG.defaultOgImage.url;
  }
  const trimmed = rawUrl.trim();
  const abs =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `${baseUrl.replace(/\/$/, '')}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;

  if (abs.toLowerCase().includes('.heic')) {
    try {
      const parsed = new URL(abs);
      if (parsed.hostname.toLowerCase() === 'cdn.shopify.com') {
        const cleanShopify = `${parsed.origin}${parsed.pathname}${parsed.searchParams.get('v') ? `?v=${parsed.searchParams.get('v')}` : ''}`;
        return `${baseUrl.replace(/\/$/, '')}/api/media/image.jpg?s=${encodeBase64Url(cleanShopify)}`;
      }
    } catch {}
  }

  return abs;
}

/**
 * Normalizes a product or category image URL for browser rendering so .heic
 * Shopify URLs always serve as optimized JPEG via /api/media/image.jpg.
 */
export function getDisplayImageUrl(rawUrl?: string | null, width?: number): string {
  if (!rawUrl || !rawUrl.trim()) {
    return '/images/hero/hero-still-life.jpg';
  }
  const trimmed = rawUrl.trim();
  if (trimmed.toLowerCase().includes('.heic')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() === 'cdn.shopify.com') {
        const cleanShopify = `${parsed.origin}${parsed.pathname}${parsed.searchParams.get('v') ? `?v=${parsed.searchParams.get('v')}` : ''}`;
        const widthParam =
          typeof width === 'number' && Number.isFinite(width)
            ? `&w=${Math.max(200, Math.min(1200, Math.round(width)))}`
            : '';
        return `/api/media/image.jpg?s=${encodeBase64Url(cleanShopify)}${widthParam}`;
      }
    } catch {}
  }
  return trimmed;
}
