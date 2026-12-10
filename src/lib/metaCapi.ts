import crypto from 'crypto';
import { cookies, headers } from 'next/headers';
import { normalizePhoneKey } from '@/lib/phone';
import { normalizeMetaCityForHash } from '@/lib/metaCustomerList';

const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;
const META_GRAPH_API_VERSION = process.env.META_GRAPH_API_VERSION || 'v22.0';

let hasLoggedMissingConfig = false;

function hashSha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function isAlreadyHashed(value: string): boolean {
  return SHA256_HEX_REGEX.test(value.trim().toLowerCase());
}

/**
 * Normalizes a Bangladesh phone number to digits-only with country code (e.g. 8801712345678).
 * If value is already a 64-char SHA-256 hex string, returns it as-is.
 */
export function normalizeMetaPhone(phone: string): string | null {
  const trimmed = phone.trim().toLowerCase();
  if (!trimmed) return null;
  if (isAlreadyHashed(trimmed)) return trimmed;

  const canonical = normalizePhoneKey(trimmed);
  if (!canonical || canonical.length < 10) return null;
  return canonical;
}

/**
 * Meta requires lowercase alphabetical characters only for city (no spaces/punctuation).
 * Strips parenthetical aliases first so "Dhaka (Metro & Greater)" -> "dhaka"
 * and "Cox's Bazar" -> "coxsbazar".
 */
export function normalizeMetaCity(city: string): string | null {
  const trimmed = city.trim().toLowerCase();
  if (!trimmed) return null;
  if (isAlreadyHashed(trimmed)) return trimmed;
  return normalizeMetaCityForHash(trimmed);
}

/**
 * Meta requires lowercase alphabetical characters for first/last name.
 */
export function normalizeMetaNamePart(namePart: string): string | null {
  const trimmed = namePart.trim().toLowerCase();
  if (!trimmed) return null;
  if (isAlreadyHashed(trimmed)) return trimmed;
  const cleaned = trimmed.replace(/[^a-z\u0980-\u09ff]/g, '');
  return cleaned || null;
}

function ensureHashed(normalizedValue: string | null | undefined): string | null {
  if (!normalizedValue) return null;
  const trimmed = normalizedValue.trim().toLowerCase();
  if (!trimmed) return null;
  return isAlreadyHashed(trimmed) ? trimmed : hashSha256(trimmed);
}

export interface MetaCapiRequestContext {
  clientIpAddress?: string;
  clientUserAgent?: string;
  fbc?: string;
  fbp?: string;
  externalIdCookie?: string;
  referer?: string;
}

/**
 * Captures request-scoped IP, User-Agent, and Meta cookies cleanly before async/after() execution.
 */
export async function captureMetaRequestContext(): Promise<MetaCapiRequestContext> {
  const ctx: MetaCapiRequestContext = {};
  try {
    const headerList = await headers();
    ctx.clientIpAddress =
      headerList.get('cf-connecting-ip')?.trim() ||
      headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      headerList.get('x-real-ip')?.trim() ||
      headerList.get('true-client-ip')?.trim() ||
      '';
    ctx.clientUserAgent = headerList.get('user-agent') || '';
    ctx.referer = headerList.get('referer') || '';

    const cookieStore = await cookies();
    ctx.fbc = cookieStore.get('_fbc')?.value;
    ctx.fbp = cookieStore.get('_fbp')?.value;
    ctx.externalIdCookie = cookieStore.get('_af_eid')?.value;
  } catch {
    // Headers/cookies may not be accessible in non-request contexts
  }
  return ctx;
}

export interface MetaCapiUserData {
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  district?: string | null;
  country?: string | null;
  externalId?: string | null;
  fbc?: string | null;
  fbp?: string | null;
  // Optional pre-hashed values (from client Advanced Matching cache)
  em?: string | null;
  ph?: string | null;
  fn?: string | null;
  ln?: string | null;
  ct?: string | null;
  external_id?: string | null;
}

export interface MetaCapiCustomData {
  currency?: string;
  value?: number;
  content_name?: string;
  content_category?: string;
  content_ids?: string[];
  contents?: Array<{ id: string; quantity: number; item_price?: number }>;
  content_type?: string;
  num_items?: number;
  order_id?: string;
}

export interface SendMetaEventParams {
  eventName: 'PageView' | 'Purchase' | 'InitiateCheckout' | 'AddToCart' | 'ViewContent' | string;
  eventId: string; // Crucial for deduplication with browser pixel
  eventSourceUrl?: string;
  userData?: MetaCapiUserData;
  customData?: MetaCapiCustomData;
  requestContext?: MetaCapiRequestContext;
}

/**
 * Dispatches server-side conversion event to Meta Conversions API (CAPI).
 * Deduplicates automatically against browser Meta Pixel via event_id.
 */
export async function sendMetaCapiEvent(
  params: SendMetaEventParams
): Promise<{ success: boolean; error?: string }> {
  const pixelId =
    process.env.META_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    process.env.FACEBOOK_PIXEL_ID ||
    process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID;

  const accessToken =
    process.env.META_ACCESS_TOKEN ||
    process.env.FACEBOOK_ACCESS_TOKEN ||
    process.env.META_CAPI_TOKEN;

  if (!pixelId || !accessToken) {
    if (!hasLoggedMissingConfig) {
      hasLoggedMissingConfig = true;
      console.warn(
        '[Meta CAPI] Skipped: missing env vars',
        JSON.stringify({ hasPixelId: Boolean(pixelId), hasAccessToken: Boolean(accessToken) })
      );
    }
    return { success: false, error: 'Meta Pixel ID or Access Token not configured in environment' };
  }

  try {
    const reqCtx = params.requestContext ?? (await captureMetaRequestContext());
    const userData = params.userData || {};

    const clientIpAddress = reqCtx.clientIpAddress || '';
    const clientUserAgent = reqCtx.clientUserAgent || '';
    const fbc = userData.fbc || reqCtx.fbc;
    const fbp = userData.fbp || reqCtx.fbp;

    const userPayload: Record<string, unknown> = {};

    // Email (em)
    const rawEmail = userData.em || userData.email;
    if (rawEmail) {
      const trimmedEmail = rawEmail.trim().toLowerCase();
      if (isAlreadyHashed(trimmedEmail) || trimmedEmail.includes('@')) {
        const hashedEm = ensureHashed(trimmedEmail);
        if (hashedEm) userPayload.em = [hashedEm];
      }
    }

    // Phone (ph)
    const rawPhone = userData.ph || userData.phone;
    if (rawPhone) {
      const normalizedPh = normalizeMetaPhone(rawPhone);
      const hashedPh = ensureHashed(normalizedPh);
      if (hashedPh) userPayload.ph = [hashedPh];
    }

    // First & Last Name (fn, ln)
    if (userData.fn || userData.firstName) {
      const hashedFn = ensureHashed(normalizeMetaNamePart((userData.fn || userData.firstName)!));
      if (hashedFn) userPayload.fn = [hashedFn];
    }
    if (userData.ln || userData.lastName) {
      const hashedLn = ensureHashed(normalizeMetaNamePart((userData.ln || userData.lastName)!));
      if (hashedLn) userPayload.ln = [hashedLn];
    }
    if ((!userPayload.fn || !userPayload.ln) && userData.fullName) {
      const parts = userData.fullName.trim().split(/\s+/).filter(Boolean);
      if (!userPayload.fn && parts.length > 0) {
        const hashedFn = ensureHashed(normalizeMetaNamePart(parts[0]));
        if (hashedFn) userPayload.fn = [hashedFn];
      }
      if (!userPayload.ln && parts.length > 1) {
        const hashedLn = ensureHashed(normalizeMetaNamePart(parts[parts.length - 1]));
        if (hashedLn) userPayload.ln = [hashedLn];
      }
    }

    // City / District (ct)
    const rawCity = userData.ct || userData.district;
    if (rawCity) {
      const hashedCt = ensureHashed(normalizeMetaCity(rawCity));
      if (hashedCt) userPayload.ct = [hashedCt];
    }

    // Country (always 'bd' for Adorous Fashion Bangladesh unless overridden)
    const rawCountry = (userData.country || 'bd').trim().toLowerCase();
    const hashedCountry = ensureHashed(rawCountry);
    if (hashedCountry) {
      userPayload.country = [hashedCountry];
    }

    // External ID (external_id)
    const rawExternalId = userData.external_id || userData.externalId || reqCtx.externalIdCookie;
    if (rawExternalId) {
      const hashedEid = ensureHashed(rawExternalId.trim().toLowerCase());
      if (hashedEid) userPayload.external_id = [hashedEid];
    }

    if (clientIpAddress) userPayload.client_ip_address = clientIpAddress;
    if (clientUserAgent) userPayload.client_user_agent = clientUserAgent;
    if (fbc) userPayload.fbc = fbc;
    if (fbp) userPayload.fbp = fbp;

    const customDataInput = params.customData || {};
    const customDataPayload: Record<string, unknown> = {};

    const isCommerceEvent = params.eventName !== 'PageView';
    if (isCommerceEvent) {
      if (customDataInput.currency !== undefined || customDataInput.value !== undefined) {
        customDataPayload.currency = customDataInput.currency || 'BDT';
      }
      if (typeof customDataInput.value === 'number' && Number.isFinite(customDataInput.value)) {
        customDataPayload.value = customDataInput.value;
      }
      if (customDataInput.content_type || customDataInput.content_ids?.length) {
        customDataPayload.content_type = customDataInput.content_type || 'product';
      }
      if (customDataInput.content_name) customDataPayload.content_name = customDataInput.content_name;
      if (customDataInput.content_category) customDataPayload.content_category = customDataInput.content_category;
      if (customDataInput.content_ids?.length) customDataPayload.content_ids = customDataInput.content_ids;
      if (customDataInput.contents?.length) customDataPayload.contents = customDataInput.contents;
      if (typeof customDataInput.num_items === 'number') customDataPayload.num_items = customDataInput.num_items;
      if (customDataInput.order_id) customDataPayload.order_id = customDataInput.order_id;
    }

    const eventPayload: Record<string, unknown> = {
      event_name: params.eventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: params.eventId,
      event_source_url:
        params.eventSourceUrl || reqCtx.referer || 'https://adorousfashion.store',
      action_source: 'website',
      user_data: userPayload,
    };

    if (Object.keys(customDataPayload).length > 0) {
      eventPayload.custom_data = customDataPayload;
    }

    const bodyPayload: Record<string, unknown> = {
      data: [eventPayload],
    };
    const testEventCode = process.env.META_TEST_EVENT_CODE?.trim();
    if (testEventCode) {
      bodyPayload.test_event_code = testEventCode;
    }

    const res = await fetch(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      const errBody = await res.text();
      console.warn(
        `[Meta CAPI] Event "${params.eventName}" (${params.eventId}) failed (${res.status}):`,
        errBody
      );
      return { success: false, error: errBody };
    }

    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to dispatch Meta CAPI event';
    console.error('[Meta CAPI] Error dispatching server event:', error);
    return { success: false, error: message };
  }
}
