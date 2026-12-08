let runtimePixelId =
  process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID ||
  process.env.FACEBOOK_PIXEL_ID ||
  process.env.NEXT_PUBLIC_META_PIXEL_ID ||
  process.env.META_PIXEL_ID ||
  '';

const MATCH_STORAGE_KEY = 'adorous_fb_match_v1';
const EXTERNAL_ID_STORAGE_KEY = 'adorous_fb_eid';
const EXTERNAL_ID_COOKIE = '_af_eid';
const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;

export interface AdvancedMatchInput {
  customerId?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
  district?: string | null;
  country?: string | null;
  externalId?: string | null;
}

export interface StoredAdvancedMatch {
  em?: string;
  ph?: string;
  fn?: string;
  ln?: string;
  ct?: string;
  country?: string;
  external_id?: string;
}

export interface TrackFbEventOptions {
  eventID?: string;
  skipCapi?: boolean;
  userData?: AdvancedMatchInput;
}

export const setPixelId = (id: string) => {
  runtimePixelId = id;
};

export const getPixelId = () => runtimePixelId;

export function generateEventId(prefix = 'evt'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

export function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function writeFirstPartyCookie(name: string, value: string, maxAgeSeconds = 365 * 24 * 60 * 60) {
  if (typeof document === 'undefined') return;
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

export function getExternalId(): string {
  if (typeof window === 'undefined') return '';
  const fromCookie = readCookie(EXTERNAL_ID_COOKIE);
  if (fromCookie) {
    try {
      localStorage.setItem(EXTERNAL_ID_STORAGE_KEY, fromCookie);
    } catch {}
    return fromCookie;
  }
  let stored = '';
  try {
    stored = localStorage.getItem(EXTERNAL_ID_STORAGE_KEY) || '';
  } catch {}
  if (!stored) {
    stored = generateEventId('af');
  }
  try {
    localStorage.setItem(EXTERNAL_ID_STORAGE_KEY, stored);
  } catch {}
  writeFirstPartyCookie(EXTERNAL_ID_COOKIE, stored);
  return stored;
}

function setExternalId(id: string) {
  const cleaned = id.trim();
  if (!cleaned || typeof window === 'undefined') return;
  try {
    localStorage.setItem(EXTERNAL_ID_STORAGE_KEY, cleaned);
  } catch {}
  writeFirstPartyCookie(EXTERNAL_ID_COOKIE, cleaned);
}

function normalizePhone(phone: string): string | null {
  const trimmed = phone.trim().toLowerCase();
  if (!trimmed) return null;
  if (SHA256_HEX_REGEX.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits.length < 10) return null;
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('0')) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits;
}

function normalizeCity(city: string): string | null {
  const trimmed = city.trim().toLowerCase();
  if (!trimmed) return null;
  if (SHA256_HEX_REGEX.test(trimmed)) return trimmed;
  const cleaned = trimmed.replace(/[^a-z]/g, '');
  return cleaned || null;
}

function normalizeNamePart(part: string): string | null {
  const trimmed = part.trim().toLowerCase();
  if (!trimmed) return null;
  if (SHA256_HEX_REGEX.test(trimmed)) return trimmed;
  const cleaned = trimmed.replace(/[^a-z\u0980-\u09ff]/g, '');
  return cleaned || null;
}

async function sha256Hex(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  if (SHA256_HEX_REGEX.test(normalized)) return normalized;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(normalized);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return normalized;
}

export function getStoredAdvancedMatch(): StoredAdvancedMatch {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MATCH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStoredAdvancedMatch(profile: StoredAdvancedMatch) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MATCH_STORAGE_KEY, JSON.stringify(profile));
  } catch {}
}

/**
 * Normalizes and SHA-256 hashes customer details, persists ONLY hashed values in localStorage,
 * syncs the first-party _af_eid cookie, and updates Meta Pixel Manual Advanced Matching via fbq('init', ...).
 */
export async function updateAdvancedMatching(
  input: AdvancedMatchInput
): Promise<StoredAdvancedMatch> {
  if (typeof window === 'undefined') return {};

  const existing = getStoredAdvancedMatch();
  const next: StoredAdvancedMatch = { ...existing };

  if (input.customerId || input.externalId) {
    const chosenId = (input.customerId || input.externalId)!.trim();
    if (chosenId) {
      setExternalId(chosenId);
      next.external_id = await sha256Hex(chosenId);
    }
  } else if (!next.external_id) {
    const eid = getExternalId();
    if (eid) {
      next.external_id = await sha256Hex(eid);
    }
  }

  if (input.email) {
    const cleaned = input.email.trim().toLowerCase();
    if (SHA256_HEX_REGEX.test(cleaned) || cleaned.includes('@')) {
      next.em = await sha256Hex(cleaned);
    }
  }

  if (input.phone) {
    const normalizedPh = normalizePhone(input.phone);
    if (normalizedPh) {
      next.ph = await sha256Hex(normalizedPh);
    }
  }

  if (input.firstName) {
    const fn = normalizeNamePart(input.firstName);
    if (fn) next.fn = await sha256Hex(fn);
  }
  if (input.lastName) {
    const ln = normalizeNamePart(input.lastName);
    if (ln) next.ln = await sha256Hex(ln);
  }
  if (input.fullName) {
    const parts = input.fullName.trim().split(/\s+/).filter(Boolean);
    if (!input.firstName && parts.length > 0) {
      const fn = normalizeNamePart(parts[0]);
      if (fn) next.fn = await sha256Hex(fn);
    }
    if (!input.lastName && parts.length > 1) {
      const ln = normalizeNamePart(parts[parts.length - 1]);
      if (ln) next.ln = await sha256Hex(ln);
    }
  }

  if (input.district) {
    const ct = normalizeCity(input.district);
    if (ct) next.ct = await sha256Hex(ct);
  }

  next.country = await sha256Hex((input.country || 'bd').trim().toLowerCase());

  saveStoredAdvancedMatch(next);

  const activePixelId = getPixelId();
  if (activePixelId && typeof (window as any).fbq === 'function') {
    try {
      (window as any).fbq('init', activePixelId, next);
    } catch {}
  }

  return next;
}

function buildCapiUserData(extra?: AdvancedMatchInput): Record<string, string | undefined> {
  const cached = getStoredAdvancedMatch();
  const eid = getExternalId();
  return {
    ...cached,
    ...(extra?.email ? { email: extra.email } : {}),
    ...(extra?.phone ? { phone: extra.phone } : {}),
    ...(extra?.fullName ? { fullName: extra.fullName } : {}),
    ...(extra?.district ? { district: extra.district } : {}),
    ...(extra?.customerId || extra?.externalId
      ? { externalId: (extra.customerId || extra.externalId) || undefined }
      : {}),
    ...(!cached.external_id && eid ? { externalId: eid } : {}),
    country: cached.country || 'bd',
    fbp: readCookie('_fbp'),
    fbc: readCookie('_fbc'),
  };
}

export function dispatchServerCapiEvent(
  eventName: string,
  eventId: string,
  customData: Record<string, any> = {},
  extraUserData?: AdvancedMatchInput
) {
  if (typeof window === 'undefined') return;
  try {
    const payload = {
      eventName,
      eventId,
      eventSourceUrl: window.location.href,
      userData: buildCapiUserData(extraUserData),
      customData,
    };
    fetch('/api/analytics/meta-capi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export const pageview = (existingEventId?: string) => {
  if (typeof window === 'undefined') return;
  const eventId = existingEventId || generateEventId('pv');

  // Ensure persistent first-party external_id cookie is always present
  getExternalId();

  if (!existingEventId && typeof (window as any).fbq === 'function') {
    (window as any).fbq('track', 'PageView', {}, { eventID: eventId });
  }

  dispatchServerCapiEvent('PageView', eventId, {});
};

export const event = (
  name: string,
  options: Record<string, any> = {},
  eventOptions?: TrackFbEventOptions
) => {
  if (typeof window === 'undefined') return;

  // Ensure persistent first-party external_id cookie is always present
  getExternalId();

  const eventId = eventOptions?.eventID || generateEventId(name.toLowerCase());

  if (typeof (window as any).fbq === 'function') {
    (window as any).fbq('track', name, options, { eventID: eventId });
  }

  if (!eventOptions?.skipCapi) {
    dispatchServerCapiEvent(name, eventId, options, eventOptions?.userData);
  }
};
