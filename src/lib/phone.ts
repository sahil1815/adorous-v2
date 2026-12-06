/**
 * Canonical phone, email, and identity normalization helpers for Bangladesh e-commerce.
 * Used to reliably match customers across checkout drafts, official orders, and sign-in leads
 * regardless of formatting differences (e.g. "1806387612" vs "01806387612" vs "+8801806387612").
 */

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Converts Bengali numerals (০-৯) to ASCII (0-9) and strips all non-digit characters.
 */
export function extractDigits(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const ascii = raw.replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch);
  return ascii.replace(/[^0-9]/g, '');
}

/**
 * Normalizes a phone string into a canonical match key:
 * - Bangladesh mobile numbers (1XXXXXXXXX, 01XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX,
 *   008801XXXXXXXXX, +88001XXXXXXXXX) all normalize to "8801XXXXXXXXX" (13 digits).
 * - Non-Bangladesh numbers with at least 8 digits normalize to their stripped digit string.
 * - Partial/invalid numbers with fewer than 8 digits return null to avoid false-positive matches.
 */
export function normalizePhoneKey(raw?: string | null): string | null {
  let digits = extractDigits(raw);
  if (digits.length < 8) return null;

  // Strip international "00" prefix before Bangladesh country code
  if (digits.startsWith('00880') && digits.length >= 15) {
    digits = digits.slice(2);
  }

  // Handle common typo "+88001XXXXXXXXX" (extra 0 after 880)
  if (digits.startsWith('88001') && digits.length === 14) {
    return `880${digits.slice(4)}`;
  }

  // Standard 13-digit BD format: 8801[3-9]XXXXXXXX
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits;
  }

  // Standard 11-digit BD local format: 01[3-9]XXXXXXXX
  if (digits.startsWith('01') && digits.length === 11) {
    return `880${digits.slice(1)}`;
  }

  // 10-digit BD number without leading 0 (entered after visual "+880" prefix): 1[3-9]XXXXXXXX
  if (digits.startsWith('1') && digits.length === 10) {
    return `880${digits}`;
  }

  return digits;
}

/**
 * Formats a complete Bangladesh mobile number as "+8801XXXXXXXXX".
 * If the input is partial or non-Bangladesh, returns the trimmed raw string (or null if empty).
 */
export function formatBdPhoneE164(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const key = normalizePhoneKey(trimmed);
  if (key && key.startsWith('8801') && key.length === 13) {
    return `+${key}`;
  }

  return trimmed;
}

/**
 * Normalizes an email address for reliable case-insensitive matching.
 */
export function normalizeEmailKey(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !normalized.includes('@') || normalized.length < 5) {
    return null;
  }
  return normalized;
}

/**
 * Builds a conservative customer+address fingerprint used ONLY as a last-resort fallback
 * when a draft checkout has neither a valid phone number nor an email address.
 */
export function buildAddressFingerprint(
  fullName?: string | null,
  district?: string | null,
  address?: string | null
): string | null {
  const cleanName = (fullName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanDistrict = (district || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanAddress = (address || '').trim().toLowerCase().replace(/\s+/g, ' ');

  if (
    !cleanName ||
    cleanName === 'anonymous visitor' ||
    cleanName === 'valued customer' ||
    cleanName.length < 3 ||
    !cleanDistrict ||
    cleanAddress.length < 8
  ) {
    return null;
  }

  return `${cleanName}|${cleanDistrict}|${cleanAddress}`;
}
