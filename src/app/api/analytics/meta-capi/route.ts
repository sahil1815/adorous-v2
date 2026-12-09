import { NextRequest, NextResponse, after } from 'next/server';
import { captureMetaRequestContext, sendMetaCapiEvent } from '@/lib/metaCapi';

export const dynamic = 'force-dynamic';

// Note: 'Purchase' is intentionally excluded here because authoritative Purchase events
// are dispatched strictly server-side inside createOrder() after DB persistence.
const ALLOWED_BROWSER_EVENTS = new Set([
  'PageView',
  'ViewContent',
  'AddToCart',
  'InitiateCheckout',
  'Search',
  'Lead',
  'Contact',
  'CompleteRegistration',
]);

const RATE_WINDOW_MS = 60 * 1000;
const MAX_EVENTS_PER_WINDOW = 60;
const MAX_CUSTOM_VALUE_BDT = 500_000;
const capiRateMap = new Map<string, { count: number; windowStart: number }>();
let lastRateCleanup = Date.now();

function checkCapiRateLimit(ipKey: string): boolean {
  const now = Date.now();
  if (now - lastRateCleanup > 5 * 60 * 1000) {
    lastRateCleanup = now;
    for (const [key, entry] of capiRateMap.entries()) {
      if (now - entry.windowStart > RATE_WINDOW_MS) {
        capiRateMap.delete(key);
      }
    }
  }

  const existing = capiRateMap.get(ipKey);
  if (!existing || now - existing.windowStart > RATE_WINDOW_MS) {
    capiRateMap.set(ipKey, { count: 1, windowStart: now });
    return true;
  }

  if (existing.count >= MAX_EVENTS_PER_WINDOW) {
    return false;
  }

  existing.count += 1;
  return true;
}

function isSameOriginBrowserRequest(req: NextRequest): boolean {
  const secFetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const allowedHosts = new Set<string>();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://adorousfashion.store';
  try {
    const canonicalHost = new URL(siteUrl).hostname.toLowerCase();
    allowedHosts.add(canonicalHost);
    allowedHosts.add(`www.${canonicalHost.replace(/^www\./, '')}`);
  } catch {}

  const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
  if (reqHost) {
    allowedHosts.add(reqHost);
  }

  const originOrReferer = req.headers.get('origin') || req.headers.get('referer') || '';
  if (originOrReferer) {
    try {
      const parsedHost = new URL(originOrReferer).hostname.toLowerCase();
      return allowedHosts.has(parsedHost);
    } catch {
      return false;
    }
  }

  return secFetchSite === 'same-origin' || secFetchSite === 'same-site';
}

export async function POST(req: NextRequest) {
  if (!isSameOriginBrowserRequest(req)) {
    return NextResponse.json({ success: false, error: 'Forbidden origin' }, { status: 403 });
  }

  const clientIp =
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    'unknown';
  if (!checkCapiRateLimit(clientIp)) {
    return NextResponse.json({ success: false, error: 'Too many analytics events' }, { status: 429 });
  }

  try {
    const body = await req.json();
    const { eventName, eventId, eventSourceUrl, userData, customData } = body || {};

    if (!eventName || typeof eventName !== 'string' || !ALLOWED_BROWSER_EVENTS.has(eventName)) {
      return NextResponse.json({ success: false, error: 'Invalid or unsupported eventName' }, { status: 400 });
    }

    if (!eventId || typeof eventId !== 'string' || eventId.length > 128) {
      return NextResponse.json({ success: false, error: 'Missing or invalid eventId' }, { status: 400 });
    }

    // Sanitize customData bounds to prevent ad-value poisoning
    const rawCustom = customData && typeof customData === 'object' ? customData : {};
    const sanitizedCustomData: Record<string, unknown> = { ...rawCustom };
    if (sanitizedCustomData.value !== undefined) {
      const numericVal = Number(sanitizedCustomData.value);
      sanitizedCustomData.value =
        Number.isFinite(numericVal) && numericVal >= 0
          ? Math.min(numericVal, MAX_CUSTOM_VALUE_BDT)
          : 0;
    }
    if (Array.isArray(sanitizedCustomData.content_ids)) {
      sanitizedCustomData.content_ids = sanitizedCustomData.content_ids.slice(0, 50);
    }
    if (Array.isArray(sanitizedCustomData.contents)) {
      sanitizedCustomData.contents = sanitizedCustomData.contents.slice(0, 50);
    }

    // Snapshot headers & cookies before responding so after() always has exact IP, UA, _fbp, _fbc, _af_eid
    const requestContext = await captureMetaRequestContext();
    const resolvedSourceUrl =
      typeof eventSourceUrl === 'string' && eventSourceUrl.startsWith('http')
        ? eventSourceUrl
        : requestContext.referer || 'https://adorousfashion.store';

    after(async () => {
      await sendMetaCapiEvent({
        eventName,
        eventId,
        eventSourceUrl: resolvedSourceUrl,
        userData: userData && typeof userData === 'object' ? userData : {},
        customData: sanitizedCustomData,
        requestContext,
      });
    });

    return NextResponse.json({ success: true, queued: true });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request payload' }, { status: 400 });
  }
}
