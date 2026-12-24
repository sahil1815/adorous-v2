import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { verifyAdminSession } from '@/lib/adminAuth';
import { isR2Configured, r2PutObject } from '@/lib/r2Storage';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_FOLDERS = new Set(['products', 'lookbook', 'categories']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif|avif)$/i;

function sanitizeSlug(rawName: string): string {
  const withoutExt = rawName.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'image';
}

export async function POST(req: Request) {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      {
        success: false,
        code: 'R2_NOT_CONFIGURED',
        error: 'Cloudflare R2 credentials are not configured.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  try {
    const formData = await req.formData();
    const rawFile = formData.get('file');
    const rawFolder = typeof formData.get('folder') === 'string'
      ? (formData.get('folder') as string).trim().toLowerCase()
      : 'products';
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'products';

    if (!(rawFile instanceof File)) {
      return NextResponse.json(
        { success: false, error: 'No image file provided.' },
        { status: 400 }
      );
    }

    if (rawFile.size <= 0 || rawFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: 'Image must be between 1 byte and 15 MB.' },
        { status: 400 }
      );
    }

    const isImageMime = (rawFile.type || '').toLowerCase().startsWith('image/');
    const isImageExt = ALLOWED_EXTENSIONS.test(rawFile.name || '');
    if (!isImageMime && !isImageExt) {
      return NextResponse.json(
        { success: false, error: 'Unsupported file type. Upload JPG, PNG, WebP, AVIF, or HEIC.' },
        { status: 400 }
      );
    }

    const inputBuffer = Buffer.from(await rawFile.arrayBuffer());
    const optimized = await sharp(inputBuffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();

    const now = new Date();
    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const cleanSlug = sanitizeSlug(rawFile.name || 'image');
    const key = `${folder}/${yyyy}-${mm}/${cleanSlug}-${randomUUID().slice(0, 8)}.jpg`;

    const uploaded = await r2PutObject({
      key,
      body: optimized,
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    return NextResponse.json(
      {
        success: true,
        url: uploaded.url,
        key: uploaded.key,
        bytes: optimized.byteLength,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store, private' } }
    );
  } catch (err) {
    console.error('[api/admin/upload-image] Upload failed:', err);
    return NextResponse.json(
      { success: false, error: 'Image optimization or upload failed. Please try again.' },
      { status: 500 }
    );
  }
}
