import { NextRequest, NextResponse, after } from 'next/server';
import { captureMetaRequestContext, sendMetaCapiEvent } from '@/lib/metaCapi';

export const dynamic = 'force-dynamic';

const ALLOWED_EVENTS = new Set([
  'PageView',
  'ViewContent',
  'AddToCart',
  'InitiateCheckout',
  'Purchase',
  'Search',
  'Lead',
  'Contact',
  'CompleteRegistration',
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { eventName, eventId, eventSourceUrl, userData, customData } = body || {};

    if (!eventName || typeof eventName !== 'string' || !ALLOWED_EVENTS.has(eventName)) {
      return NextResponse.json({ success: false, error: 'Invalid or unsupported eventName' }, { status: 400 });
    }

    if (!eventId || typeof eventId !== 'string' || eventId.length > 128) {
      return NextResponse.json({ success: false, error: 'Missing or invalid eventId' }, { status: 400 });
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
        customData: customData && typeof customData === 'object' ? customData : {},
        requestContext,
      });
    });

    return NextResponse.json({ success: true, queued: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
