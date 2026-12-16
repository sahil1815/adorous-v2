import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';

const ALLOWED_SHOPIFY_PREFIX = '/s/files/1/0693/0402/5136/';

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
      .resize({ width: 1200, withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    return new NextResponse(new Uint8Array(optimized), {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800',
      },
    });
  } catch {
    return new NextResponse('Image conversion failed', { status: 502 });
  }
}
