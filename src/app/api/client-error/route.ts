import { NextRequest, NextResponse } from 'next/server';
import { getServerBuildId } from '@/lib/buildId';

export const dynamic = 'force-dynamic';

// Simple per-IP in-memory rate limit (20 reports per 60 seconds)
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 20;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  // Opportunistic cleanup to keep map bounded
  if (ipHits.size > 500) {
    for (const [key, entry] of ipHits.entries()) {
      if (now > entry.resetAt) ipHits.delete(key);
    }
  }

  const existing = ipHits.get(ip);
  if (!existing || now > existing.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }

  existing.count += 1;
  return existing.count > RATE_LIMIT;
}

function cleanString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export async function POST(req: NextRequest) {
  const headers = {
    'Cache-Control': 'no-store, no-cache, max-age=0, must-revalidate',
  };

  try {
    const forwarded = req.headers.get('x-forwarded-for') || '';
    const ip = forwarded.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';

    if (isRateLimited(ip)) {
      return NextResponse.json({ ok: true, throttled: true }, { status: 202, headers });
    }

    const rawText = await req.text();
    if (!rawText || rawText.length > 4096) {
      return NextResponse.json({ ok: false }, { status: 400, headers });
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return NextResponse.json({ ok: false }, { status: 400, headers });
    }

    const ua = cleanString(req.headers.get('user-agent') || '', 180);
    const report = {
      boundary: cleanString(body.boundary, 20) || 'unknown',
      name: cleanString(body.name, 80),
      message: cleanString(body.message, 300),
      digest: cleanString(body.digest, 80),
      pathname: cleanString(body.pathname, 200) || '/',
      clientBuildId: cleanString(body.buildId, 64),
      serverBuildId: getServerBuildId(),
      staleBuild: Boolean(body.staleBuild),
      transientNetwork: Boolean(body.transientNetwork),
      ua,
      ts: new Date().toISOString(),
    };

    console.error('[ClientErrorReport]', JSON.stringify(report));

    return NextResponse.json({ ok: true }, { status: 202, headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200, headers });
  }
}
