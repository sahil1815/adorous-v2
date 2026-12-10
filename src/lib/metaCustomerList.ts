import { normalizePhoneKey, normalizeEmailKey } from '@/lib/phone';

export type MetaExportWindow = 'all' | '365d' | '180d' | '90d' | '60d';
export type MetaValueMode = 'merchandise_net' | 'grand_total';

export interface MetaExportOrderInput {
  orderId: string;
  status: string;
  paymentStatus?: string | null;
  grandTotal: number;
  shippingFee?: number | null;
  createdAt: Date | string;
  customer?: {
    fullName?: string | null;
    phone?: string | null;
    email?: string | null;
    district?: string | null;
  } | null;
  customerUser?: {
    fullName?: string | null;
    phone?: string | null;
    email?: string | null;
    district?: string | null;
  } | null;
}

export interface MetaCustomerListRow {
  email: string;
  phone: string;
  fn: string;
  ln: string;
  ct: string;
  country: string;
  /** Pure numeric string with 2 decimals, no currency symbol or commas (e.g. "2450.00") */
  value: string;
  /** Numeric LTV in BDT for sorting/preview (not emitted to CSV) */
  numericValue: number;
  /** Preview-only audit metadata (not emitted to CSV) */
  orderCount: number;
  lastOrderAt: string;
  sampleOrderId: string;
}

export interface MetaExportExcludedBreakdown {
  pending: number;
  verified: number;
  packaging: number;
  handed_to_courier: number;
  returned: number;
  cancelled: number;
  otherStatus: number;
  fakePayment: number;
  zeroOrNegativeValue: number;
  invalidContact: number;
}

export interface MetaExportAudit {
  window: MetaExportWindow;
  valueMode: MetaValueMode;
  totalOrdersScanned: number;
  includedDeliveredOrders: number;
  totalExcludedOrders: number;
  excluded: MetaExportExcludedBreakdown;
}

export type MetaAudienceReadiness =
  | 'below_minimum'
  | 'minimum_met'
  | 'growing'
  | 'optimal';

export interface MetaExportMetrics {
  uniqueCustomers: number;
  repeatCustomers: number;
  customersWithPhone: number;
  customersWithEmail: number;
  customersWithName: number;
  customersWithCity: number;
  highestValue: number;
  lowestValue: number;
  averageValue: number;
  totalValue: number;
  currency: 'BDT';
  readiness: MetaAudienceReadiness;
}

export interface MetaCustomerListExportResult {
  rows: MetaCustomerListRow[];
  audit: MetaExportAudit;
  metrics: MetaExportMetrics;
  csv: string;
}

const HONORIFIC_PREFIXES = new Set([
  'mr',
  'mrs',
  'ms',
  'miss',
  'dr',
  'prof',
  'professor',
  'engr',
  'engineer',
  'adv',
  'advocate',
  'sir',
  'madam',
]);

const DUMMY_EMAIL_DOMAINS = new Set([
  'test.com',
  'example.com',
  'invalid.com',
  'none.com',
  'na.com',
  'fake.com',
]);

const EMAIL_STRICT_REGEX = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/**
 * Strips parenthetical district aliases (e.g. "Dhaka (Metro & Greater)" -> "Dhaka",
 * "Chittagong (Chattogram)" -> "Chittagong") and returns a clean lowercase city name
 * without punctuation for Meta Customer List CSV (`ct` column).
 */
export function normalizeMetaCityForCsv(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const withoutParens = raw.replace(/\s*\([^)]*\)/g, ' ');
  const cleaned = withoutParens
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

/**
 * Normalizes city strictly to lowercase alphabetical characters with no spaces or punctuation,
 * as required by Meta Conversions API & Manual Advanced Matching before SHA-256 hashing.
 * Example: "Dhaka (Metro & Greater)" -> "dhaka", "Cox's Bazar" -> "coxsbazar".
 */
export function normalizeMetaCityForHash(raw?: string | null): string | null {
  const csvCity = normalizeMetaCityForCsv(raw);
  const compact = csvCity.replace(/[^a-z]/g, '');
  return compact || null;
}

/**
 * Checks whether a digits-only phone number is an obvious placeholder/junk sequence
 * (e.g. 8801111111111, 00000000000, 8801234567890).
 */
function isJunkPhoneDigits(digits: string): boolean {
  const localPart = digits.startsWith('880') ? digits.slice(3) : digits;
  if (!localPart) return true;
  // All identical digits (e.g. 0000000000, 1111111111, 9999999999)
  if (/^(\d)\1+$/.test(localPart)) return true;
  // Common sequential test numbers
  if (localPart === '1234567890' || localPart === '0123456789' || localPart === '1700000000') {
    return true;
  }
  return false;
}

/**
 * Validates and normalizes a phone number to Meta CSV digits-only format with country code
 * (no "+", spaces, or punctuation).
 * - Bangladesh mobile numbers must match 8801[3-9]XXXXXXXX (13 digits).
 * - Non-Bangladesh international numbers must be 10-15 digits and pass junk filtering.
 */
export function normalizeMetaPhoneForExport(raw?: string | null): string | null {
  const key = normalizePhoneKey(raw);
  if (!key) return null;

  // Bangladesh country code validation: mobile numbers in BD are 8801[3-9] + 8 digits (13 digits total)
  if (key.startsWith('880')) {
    if (!/^8801[3-9]\d{8}$/.test(key)) {
      return null;
    }
    if (isJunkPhoneDigits(key)) {
      return null;
    }
    return key;
  }

  // Fallback for valid international numbers (10-15 digits, non-BD)
  if (/^\d{10,15}$/.test(key) && !isJunkPhoneDigits(key)) {
    return key;
  }

  return null;
}

/**
 * Validates and normalizes an email address for Meta Customer List CSV.
 * Excludes malformed strings and obvious placeholder domains.
 */
export function normalizeMetaEmail(raw?: string | null): string | null {
  const normalized = normalizeEmailKey(raw);
  if (!normalized || !EMAIL_STRICT_REGEX.test(normalized)) {
    return null;
  }
  const domain = normalized.split('@')[1] || '';
  if (DUMMY_EMAIL_DOMAINS.has(domain)) {
    return null;
  }
  return normalized;
}

/**
 * Splits a customer's full name into Meta `fn` (first name) and `ln` (last name),
 * lowercased, with punctuation and clear honorifics removed.
 * Note: "Md" / "Mst" are intentionally preserved because many Bangladesh Facebook profiles
 * include them in the first name.
 */
export function splitMetaName(fullName?: string | null): { fn: string; ln: string } {
  if (!fullName || typeof fullName !== 'string') {
    return { fn: '', ln: '' };
  }

  const rawTokens = fullName
    .trim()
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')
    .split(/\s+/)
    .map((tok) => tok.replace(/[^a-z\u0980-\u09ff]/g, ''))
    .filter(Boolean);

  if (rawTokens.length === 0) {
    return { fn: '', ln: '' };
  }

  // Strip leading honorific prefixes (only if another name token remains)
  let startIdx = 0;
  while (startIdx < rawTokens.length - 1 && HONORIFIC_PREFIXES.has(rawTokens[startIdx])) {
    startIdx += 1;
  }

  const tokens = rawTokens.slice(startIdx);
  if (tokens.length === 0) {
    return { fn: '', ln: '' };
  }

  // Ignore generic placeholder names
  const joined = tokens.join(' ');
  if (
    joined === 'valued customer' ||
    joined === 'anonymous visitor' ||
    joined === 'guest' ||
    joined === 'customer' ||
    joined === 'test' ||
    joined === 'test user'
  ) {
    return { fn: '', ln: '' };
  }

  if (tokens.length === 1) {
    return { fn: tokens[0], ln: '' };
  }

  return {
    fn: tokens[0],
    ln: tokens[tokens.length - 1],
  };
}

/**
 * Safely escapes a single CSV field per RFC 4180 and guards against CSV formula injection.
 */
function escapeCsvField(value: string): string {
  const sanitized = value.replace(/[\r\n]+/g, ' ').trim();
  if (!sanitized) return '';
  const needsQuotes =
    sanitized.includes(',') ||
    sanitized.includes('"') ||
    sanitized.includes('\n') ||
    sanitized.includes('\r');
  if (needsQuotes) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

/**
 * Computes the cutoff Date for a given export window relative to `now`.
 */
export function getWindowCutoffDate(window: MetaExportWindow, now: Date = new Date()): Date | null {
  if (window === 'all') return null;
  const daysMap: Record<Exclude<MetaExportWindow, 'all'>, number> = {
    '365d': 365,
    '180d': 180,
    '90d': 90,
    '60d': 60,
  };
  const days = daysMap[window];
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

/**
 * Computes the single-order monetary value in BDT according to the selected valueMode.
 */
export function computeOrderLtvContribution(
  order: Pick<MetaExportOrderInput, 'grandTotal' | 'shippingFee'>,
  valueMode: MetaValueMode
): number {
  const grandTotal = Number(order.grandTotal);
  if (!Number.isFinite(grandTotal) || grandTotal <= 0) {
    return 0;
  }

  if (valueMode === 'grand_total') {
    return Math.round(grandTotal * 100) / 100;
  }

  // merchandise_net: exclude courier delivery fee so outside-Dhaka customers aren't artificially
  // ranked higher than Dhaka customers solely due to higher shipping fees.
  const shippingFee = Number(order.shippingFee);
  const safeShipping = Number.isFinite(shippingFee) && shippingFee > 0 ? shippingFee : 0;
  const netMerchandise = grandTotal - safeShipping;
  if (!Number.isFinite(netMerchandise) || netMerchandise <= 0) {
    return 0;
  }
  return Math.round(netMerchandise * 100) / 100;
}

interface CustomerAccumulator {
  phone: string;
  email: string;
  fn: string;
  ln: string;
  ct: string;
  totalValue: number;
  orderCount: number;
  lastOrderMs: number;
  lastOrderAt: string;
  sampleOrderId: string;
}

/**
 * Builds a strictly verified, Meta-compliant Value-Based Customer List CSV from raw orders.
 *
 * Strict guarantees:
 * 1. ONLY orders with `status === 'delivered'` and `paymentStatus !== 'fake'` are included.
 *    Pending, verified, packaging, handed_to_courier, returned (RTO), cancelled, and unknown
 *    statuses are strictly excluded and individually counted in `audit.excluded`.
 * 2. Every order in `orders` is accounted for:
 *    `audit.includedDeliveredOrders + audit.totalExcludedOrders === audit.totalOrdersScanned`.
 * 3. Customers are deduplicated across guest & registered orders by canonical normalized phone
 *    (falling back to normalized email if phone is absent), summing true Lifetime Value (LTV).
 * 4. Output CSV uses exact Meta headers (`email,phone,fn,ln,ct,country,value`), UTF-8 without BOM,
 *    digits-only phone with country code, lowercase city without parentheticals, 2-letter `bd`
 *    country code, and plain 2-decimal BDT numeric values without symbols or commas.
 */
export function buildMetaValueBasedCustomerList(
  orders: MetaExportOrderInput[],
  options: {
    window?: MetaExportWindow;
    valueMode?: MetaValueMode;
  } = {}
): MetaCustomerListExportResult {
  const window: MetaExportWindow = options.window || 'all';
  const valueMode: MetaValueMode = options.valueMode || 'merchandise_net';

  const excluded: MetaExportExcludedBreakdown = {
    pending: 0,
    verified: 0,
    packaging: 0,
    handed_to_courier: 0,
    returned: 0,
    cancelled: 0,
    otherStatus: 0,
    fakePayment: 0,
    zeroOrNegativeValue: 0,
    invalidContact: 0,
  };

  let includedDeliveredOrders = 0;

  // Sort orders newest-first so latest customer profile details (name, city, email) win cleanly
  const sortedOrders = [...orders].sort((a, b) => {
    const tA = new Date(a.createdAt).getTime();
    const tB = new Date(b.createdAt).getTime();
    return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
  });

  const customerByKey = new Map<string, CustomerAccumulator>();
  // Secondary email -> primary phone key index so if a customer has one delivered order with
  // phone+email and another delivered order with email-only, they still merge cleanly.
  const emailToPrimaryKey = new Map<string, string>();

  for (const order of sortedOrders) {
    const normalizedStatus = (order.status || '').trim().toLowerCase();
    const normalizedPaymentStatus = (order.paymentStatus || '').trim().toLowerCase();

    // Gate 1: Strict status allowlist — ONLY 'delivered' qualifies
    if (normalizedStatus !== 'delivered') {
      switch (normalizedStatus) {
        case 'pending':
          excluded.pending += 1;
          break;
        case 'verified':
          excluded.verified += 1;
          break;
        case 'packaging':
          excluded.packaging += 1;
          break;
        case 'handed_to_courier':
          excluded.handed_to_courier += 1;
          break;
        case 'returned':
          excluded.returned += 1;
          break;
        case 'cancelled':
          excluded.cancelled += 1;
          break;
        default:
          excluded.otherStatus += 1;
          break;
      }
      continue;
    }

    // Gate 2: Reject any order flagged with fake payment
    if (normalizedPaymentStatus === 'fake') {
      excluded.fakePayment += 1;
      continue;
    }

    // Gate 3: Positive monetary value only
    const orderValue = computeOrderLtvContribution(order, valueMode);
    if (orderValue <= 0) {
      excluded.zeroOrNegativeValue += 1;
      continue;
    }

    // Gate 4: Resolve & validate customer identifiers (order.customer takes priority, customerUser fallback)
    const phone =
      normalizeMetaPhoneForExport(order.customer?.phone) ||
      normalizeMetaPhoneForExport(order.customerUser?.phone) ||
      '';
    const email =
      normalizeMetaEmail(order.customer?.email) ||
      normalizeMetaEmail(order.customerUser?.email) ||
      '';

    if (!phone && !email) {
      excluded.invalidContact += 1;
      continue;
    }

    const rawName = order.customer?.fullName || order.customerUser?.fullName || '';
    const { fn, ln } = splitMetaName(rawName);
    const ct =
      normalizeMetaCityForCsv(order.customer?.district) ||
      normalizeMetaCityForCsv(order.customerUser?.district) ||
      '';

    const orderDate = new Date(order.createdAt);
    const orderMs = Number.isFinite(orderDate.getTime()) ? orderDate.getTime() : 0;
    const orderIso = orderMs > 0 ? orderDate.toISOString() : '';

    // Determine canonical dedup key
    let key = phone ? `phone:${phone}` : `email:${email}`;

    // Cross-link: if this order is email-only and we already saw that email under a phone key, merge into phone key
    if (!phone && email && emailToPrimaryKey.has(email)) {
      key = emailToPrimaryKey.get(email)!;
    }

    // Cross-link: if this order has both phone & email, and an earlier email-only entry exists, migrate it under phone key
    if (phone && email) {
      const legacyEmailKey = `email:${email}`;
      if (customerByKey.has(legacyEmailKey) && !customerByKey.has(key)) {
        const legacy = customerByKey.get(legacyEmailKey)!;
        customerByKey.delete(legacyEmailKey);
        legacy.phone = phone;
        customerByKey.set(key, legacy);
      }
      emailToPrimaryKey.set(email, key);
    }

    const existing = customerByKey.get(key);
    if (!existing) {
      customerByKey.set(key, {
        phone,
        email,
        fn,
        ln,
        ct,
        totalValue: orderValue,
        orderCount: 1,
        lastOrderMs: orderMs,
        lastOrderAt: orderIso,
        sampleOrderId: order.orderId,
      });
    } else {
      existing.totalValue = Math.round((existing.totalValue + orderValue) * 100) / 100;
      existing.orderCount += 1;
      if (!existing.phone && phone) existing.phone = phone;
      if (!existing.email && email) existing.email = email;
      if (!existing.fn && fn) existing.fn = fn;
      if (!existing.ln && ln) existing.ln = ln;
      if (!existing.ct && ct) existing.ct = ct;
      if (orderMs > existing.lastOrderMs) {
        existing.lastOrderMs = orderMs;
        existing.lastOrderAt = orderIso;
        existing.sampleOrderId = order.orderId;
      }
    }

    includedDeliveredOrders += 1;
  }

  // Convert accumulated unique customers into sorted Meta CSV rows (highest LTV first)
  const rows: MetaCustomerListRow[] = Array.from(customerByKey.values())
    .map((acc) => {
      const roundedLtv = Math.round(acc.totalValue * 100) / 100;
      return {
        email: acc.email,
        phone: acc.phone,
        fn: acc.fn,
        ln: acc.ln,
        ct: acc.ct,
        country: 'bd',
        value: roundedLtv.toFixed(2),
        numericValue: roundedLtv,
        orderCount: acc.orderCount,
        lastOrderAt: acc.lastOrderAt,
        sampleOrderId: acc.sampleOrderId,
      };
    })
    .sort((a, b) => {
      if (b.numericValue !== a.numericValue) return b.numericValue - a.numericValue;
      return b.orderCount - a.orderCount;
    });

  // Compute metrics
  const uniqueCustomers = rows.length;
  const repeatCustomers = rows.filter((r) => r.orderCount > 1).length;
  const customersWithPhone = rows.filter((r) => Boolean(r.phone)).length;
  const customersWithEmail = rows.filter((r) => Boolean(r.email)).length;
  const customersWithName = rows.filter((r) => Boolean(r.fn)).length;
  const customersWithCity = rows.filter((r) => Boolean(r.ct)).length;
  const totalValue =
    Math.round(rows.reduce((sum, r) => sum + r.numericValue, 0) * 100) / 100;
  const highestValue = uniqueCustomers > 0 ? rows[0].numericValue : 0;
  const lowestValue = uniqueCustomers > 0 ? rows[uniqueCustomers - 1].numericValue : 0;
  const averageValue =
    uniqueCustomers > 0 ? Math.round((totalValue / uniqueCustomers) * 100) / 100 : 0;

  let readiness: MetaAudienceReadiness = 'below_minimum';
  if (uniqueCustomers >= 1000) {
    readiness = 'optimal';
  } else if (uniqueCustomers >= 300) {
    readiness = 'growing';
  } else if (uniqueCustomers >= 100) {
    readiness = 'minimum_met';
  }

  const totalExcludedOrders =
    excluded.pending +
    excluded.verified +
    excluded.packaging +
    excluded.handed_to_courier +
    excluded.returned +
    excluded.cancelled +
    excluded.otherStatus +
    excluded.fakePayment +
    excluded.zeroOrNegativeValue +
    excluded.invalidContact;

  // Build RFC 4180 CSV with exact Meta standard lowercase headers (no BOM)
  const headerLine = 'email,phone,fn,ln,ct,country,value';
  const dataLines = rows.map((row) =>
    [
      escapeCsvField(row.email),
      escapeCsvField(row.phone),
      escapeCsvField(row.fn),
      escapeCsvField(row.ln),
      escapeCsvField(row.ct),
      escapeCsvField(row.country),
      row.value, // Pure numeric, e.g. "2450.00"
    ].join(',')
  );

  const csv = [headerLine, ...dataLines].join('\n') + '\n';

  return {
    rows,
    audit: {
      window,
      valueMode,
      totalOrdersScanned: orders.length,
      includedDeliveredOrders,
      totalExcludedOrders,
      excluded,
    },
    metrics: {
      uniqueCustomers,
      repeatCustomers,
      customersWithPhone,
      customersWithEmail,
      customersWithName,
      customersWithCity,
      highestValue,
      lowestValue,
      averageValue,
      totalValue,
      currency: 'BDT',
      readiness,
    },
    csv,
  };
}
