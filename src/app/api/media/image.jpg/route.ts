import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';

const ALLOWED_SHOPIFY_PREFIX = '/s/files/1/0693/0402/5136/';
const MAX_CACHE_ENTRIES = 64;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_CONTROL_HEADER =
  'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800';

interface MediaCacheEntry {
  buffer: Uint8Array;
  etag: string;
  expiresAt: number;
}

const globalForMediaCache = globalThis as typeof globalThis & {
  __adorousMediaJpegCache?: Map<string, MediaCacheEntry>;
};

const mediaCache =
  globalForMediaCache.__adorousMediaJpegCache ?? new Map<string, MediaCacheEntry>();
if (!globalForMediaCache.__adorousMediaJpegCache) {
  globalForMediaCache.__adorousMediaJpegCache = mediaCache;
}

function parseRequestedWidth(rawWidth: string | null): number {
  if (!rawWidth) return 1200;
  const parsed = Number.parseInt(rawWidth, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1200;
  return Math.max(200, Math.min(1200, parsed));
}

export async function GET(req: NextRequest) {
  const encodedB64 = req.nextUrl.searchParams.get('s');
  const rawUrl = encodedB64
    ? Buffer.from(encodedB64, 'base64url').toString('utf8')
    : req.nextUrl.searchParams.get('u');
  if (!rawUrl) {
    return new NextResponse('Missing s or u parameter', { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return new NextResponse('Invalid URL', { status: 400 });
  }

  // Strict allowlist to prevent SSRF
  if (
    target.protocol !== 'https:' ||
    target.hostname.toLowerCase() !== 'cdn.shopify.com' ||
    !target.pathname.startsWith(ALLOWED_SHOPIFY_PREFIX)
  ) {
    return new NextResponse('Origin not allowed', { status: 403 });
  }

  const width = parseRequestedWidth(req.nextUrl.searchParams.get('w'));
  const cacheKey = `${target.toString()}|w=${width}`;
  const ifNoneMatch = req.headers.get('if-none-match');
  const now = Date.now();

  const cached = mediaCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    // Promote entry for LRU behavior
    mediaCache.delete(cacheKey);
    mediaCache.set(cacheKey, cached);
    if (ifNoneMatch === cached.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: cached.etag,
          'Cache-Control': CACHE_CONTROL_HEADER,
          'X-Media-Cache': 'HIT',
        },
      });
    }
    return new NextResponse(new Uint8Array(cached.buffer), {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        ETag: cached.etag,
        'Cache-Control': CACHE_CONTROL_HEADER,
        'X-Media-Cache': 'HIT',
      },
    });
  } else if (cached) {
    mediaCache.delete(cacheKey);
  }

  try {
    const upstream = await fetch(target.toString(), {
      headers: { Accept: 'image/jpeg,image/webp,image/*,*/*' },
      next: { revalidate: 604800 },
    });

    if (!upstream.ok) {
      return new NextResponse('Upstream image not found', { status: 404 });
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const optimized = await sharp(buffer)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    const body = new Uint8Array(optimized);
    const etag = `"${createHash('sha1').update(optimized).digest('hex')}"`;

    if (mediaCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = mediaCache.keys().next().value;
      if (oldestKey) {
        mediaCache.delete(oldestKey);
      }
    }
    mediaCache.set(cacheKey, {
      buffer: body,
      etag,
      expiresAt: now + CACHE_TTL_MS,
    });

    if (ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': CACHE_CONTROL_HEADER,
          'X-Media-Cache': 'MISS',
        },
      });
    }

    return new NextResponse(new Uint8Array(body), {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        ETag: etag,
        'Cache-Control': CACHE_CONTROL_HEADER,
        'X-Media-Cache': 'MISS',
      },
    });
  } catch {
    return new NextResponse('Image conversion failed', { status: 502 });
  }
}
