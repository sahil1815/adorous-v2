import { prisma } from '@/lib/db';
import {
  normalizePhoneKey,
  normalizeEmailKey,
  buildAddressFingerprint,
} from '@/lib/phone';

/**
 * Grace window to absorb minor timing/race differences where a debounced or onBlur
 * draft save lands on the server shortly after `createOrder` records the order.
 */
export const CONVERSION_RACE_GRACE_MS = 10 * 60 * 1000; // 10 minutes
export const ADDRESS_FALLBACK_MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const RECENT_ORDER_DRAFT_GUARD_MS = 2 * 60 * 1000; // 2 minutes

export interface MatchableDraft {
  id: string;
  sessionId: string;
  customerUserId?: string | null;
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  district?: string | null;
  address?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface MatchableOrder {
  orderId: string;
  customerUserId?: string | null;
  createdAt: Date | string;
  customer?: {
    fullName?: string | null;
    phone?: string | null;
    email?: string | null;
    district?: string | null;
    address?: string | null;
  } | null;
}

export interface OrderConversionTarget {
  orderId: string;
  sessionId?: string | null;
  customerUserId?: string | null;
  phone?: string | null;
  email?: string | null;
  fullName?: string | null;
  district?: string | null;
  address?: string | null;
  orderCreatedAt?: Date | string;
}

function toTimestampMs(value: Date | string | undefined): number {
  if (!value) return Date.now();
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Pure predicate: determines whether an abandoned draft checkout was converted by a given order.
 *
 * Handles:
 * 1. Exact sessionId match (same checkout session)
 * 2. Canonical normalized phone match (10/11/13 digit BD formats, +880, spaces, Bengali digits)
 * 3. Logged-in customerUserId match
 * 4. Case-insensitive email match
 * 5. Conservative fullName + district + address match (only when draft lacks phone & email)
 *
 * Chronology safeguard:
 * - A repeat customer who placed Order #1 yesterday and abandons a brand-new cart today
 *   will NOT have today's draft falsely marked converted by yesterday's order.
 * - A customer who starts a draft earlier (partially or fully) and completes the order later
 *   in the same or a different session WILL have all matching earlier drafts marked converted.
 * - A late debounced/onBlur draft save arriving within 10 minutes after order placement is also caught.
 */
export function doesDraftMatchOrder(
  draft: MatchableDraft,
  order: OrderConversionTarget
): boolean {
  // 1. Exact session match always converts
  if (order.sessionId && draft.sessionId && draft.sessionId === order.sessionId) {
    return true;
  }

  const orderTime = toTimestampMs(order.orderCreatedAt);
  const draftTime = toTimestampMs(draft.updatedAt);

  // Order must have been placed at or after the draft (minus small race grace buffer)
  if (orderTime < draftTime - CONVERSION_RACE_GRACE_MS) {
    return false;
  }

  // 2. Canonical phone match
  const draftPhone = normalizePhoneKey(draft.phone);
  const orderPhone = normalizePhoneKey(order.phone);
  if (draftPhone && orderPhone && draftPhone === orderPhone) {
    return true;
  }

  // 3. Authenticated account match
  if (draft.customerUserId && order.customerUserId && draft.customerUserId === order.customerUserId) {
    return true;
  }

  // 4. Normalized email match
  const draftEmail = normalizeEmailKey(draft.email);
  const orderEmail = normalizeEmailKey(order.email);
  if (draftEmail && orderEmail && draftEmail === orderEmail) {
    return true;
  }

  // 5. Conservative fallback: exact fullName + district + address when draft has no phone/email
  if (!draftPhone && !draftEmail && orderTime - draftTime <= ADDRESS_FALLBACK_MAX_WINDOW_MS) {
    const draftFp = buildAddressFingerprint(draft.fullName, draft.district, draft.address);
    const orderFp = buildAddressFingerprint(order.fullName, order.district, order.address);
    if (draftFp && orderFp && draftFp === orderFp) {
      return true;
    }
  }

  return false;
}

/**
 * Pure matcher: given a list of abandoned drafts and a list of orders, returns a map of
 * draftId -> matched orderId (choosing the earliest order that converted each draft).
 */
export function matchAbandonedDraftsToOrders(
  drafts: MatchableDraft[],
  orders: MatchableOrder[]
): Map<string, string> {
  const matches = new Map<string, string>();
  if (drafts.length === 0 || orders.length === 0) return matches;

  // Sort orders chronologically ascending so we link each draft to the earliest order that converted it
  const sortedOrders = [...orders].sort(
    (a, b) => toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt)
  );

  const byPhone = new Map<string, MatchableOrder[]>();
  const byUserId = new Map<string, MatchableOrder[]>();
  const byEmail = new Map<string, MatchableOrder[]>();
  const byAddressFp = new Map<string, MatchableOrder[]>();

  const pushToMap = (map: Map<string, MatchableOrder[]>, key: string | null, ord: MatchableOrder) => {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(ord);
    else map.set(key, [ord]);
  };

  for (const ord of sortedOrders) {
    pushToMap(byPhone, normalizePhoneKey(ord.customer?.phone), ord);
    pushToMap(byUserId, ord.customerUserId || null, ord);
    pushToMap(byEmail, normalizeEmailKey(ord.customer?.email), ord);
    pushToMap(
      byAddressFp,
      buildAddressFingerprint(ord.customer?.fullName, ord.customer?.district, ord.customer?.address),
      ord
    );
  }

  for (const draft of drafts) {
    const draftTime = toTimestampMs(draft.updatedAt);
    const minOrderTime = draftTime - CONVERSION_RACE_GRACE_MS;

    const draftPhone = normalizePhoneKey(draft.phone);
    const draftEmail = normalizeEmailKey(draft.email);

    const candidateSets: Array<{ list: MatchableOrder[]; maxWindowMs?: number }> = [];
    if (draftPhone && byPhone.has(draftPhone)) {
      candidateSets.push({ list: byPhone.get(draftPhone)! });
    }
    if (draft.customerUserId && byUserId.has(draft.customerUserId)) {
      candidateSets.push({ list: byUserId.get(draft.customerUserId)! });
    }
    if (draftEmail && byEmail.has(draftEmail)) {
      candidateSets.push({ list: byEmail.get(draftEmail)! });
    }
    if (!draftPhone && !draftEmail) {
      const draftFp = buildAddressFingerprint(draft.fullName, draft.district, draft.address);
      if (draftFp && byAddressFp.has(draftFp)) {
        candidateSets.push({
          list: byAddressFp.get(draftFp)!,
          maxWindowMs: ADDRESS_FALLBACK_MAX_WINDOW_MS,
        });
      }
    }

    let bestOrder: MatchableOrder | null = null;
    let bestOrderTime = Number.POSITIVE_INFINITY;

    for (const { list, maxWindowMs } of candidateSets) {
      for (const ord of list) {
        const ordTime = toTimestampMs(ord.createdAt);
        if (ordTime < minOrderTime) continue;
        if (maxWindowMs !== undefined && ordTime - draftTime > maxWindowMs) continue;
        if (ordTime < bestOrderTime) {
          bestOrderTime = ordTime;
          bestOrder = ord;
        }
        // Lists are sorted ascending, so first valid candidate in this bucket is the earliest
        break;
      }
    }

    if (bestOrder) {
      matches.set(draft.id, bestOrder.orderId);
    }
  }

  return matches;
}

/**
 * Server-side atomic draft conversion invoked immediately when an official Order is created
 * (via storefront checkout OR manual admin conversion).
 * Marks ALL matching abandoned drafts for the customer (same session, phone, userId, email, or address fallback)
 * as converted so neither current nor earlier partial drafts linger in Drafts & Leads.
 */
export async function markMatchingDraftCheckoutsConverted(
  target: OrderConversionTarget
): Promise<number> {
  try {
    if (!target.orderId) return 0;

    // Lightweight scalar-only query over active abandoned drafts (uses @@index([status, updatedAt]))
    const abandonedDrafts = await prisma.draftCheckout.findMany({
      where: { status: 'abandoned' },
      select: {
        id: true,
        sessionId: true,
        customerUserId: true,
        fullName: true,
        phone: true,
        email: true,
        district: true,
        address: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });

    const matchedIds: string[] = [];
    for (const draft of abandonedDrafts) {
      if (doesDraftMatchOrder(draft, target)) {
        matchedIds.push(draft.id);
      }
    }

    if (matchedIds.length === 0) {
      // Fallback: ensure the exact sessionId is updated even if outside top 500
      if (target.sessionId) {
        const res = await prisma.draftCheckout.updateMany({
          where: { sessionId: target.sessionId, status: 'abandoned' },
          data: {
            status: 'converted',
            convertedOrderId: target.orderId,
          },
        });
        return res.count;
      }
      return 0;
    }

    const res = await prisma.draftCheckout.updateMany({
      where: {
        id: { in: matchedIds },
        status: 'abandoned',
      },
      data: {
        status: 'converted',
        convertedOrderId: target.orderId,
      },
    });

    return res.count;
  } catch (error) {
    console.warn('[markMatchingDraftCheckoutsConverted] Non-fatal error:', error);
    return 0;
  }
}

/**
 * Reconciles any stale 'abandoned' DraftCheckout records whose customer already has a matching
 * official Order in the database (including historical records created before this fix).
 * Persists status='converted' and convertedOrderId to DB idempotently.
 */
export async function reconcileConvertedDraftCheckouts(): Promise<number> {
  try {
    const abandonedDrafts = await prisma.draftCheckout.findMany({
      where: { status: 'abandoned' },
      select: {
        id: true,
        sessionId: true,
        customerUserId: true,
        fullName: true,
        phone: true,
        email: true,
        district: true,
        address: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });

    if (abandonedDrafts.length === 0) return 0;

    let earliestDraftMs = Number.POSITIVE_INFINITY;
    for (const d of abandonedDrafts) {
      const ms = d.updatedAt.getTime();
      if (ms < earliestDraftMs) earliestDraftMs = ms;
    }

    const orderSince = new Date(earliestDraftMs - CONVERSION_RACE_GRACE_MS);

    const recentOrders = await prisma.order.findMany({
      where: {
        createdAt: { gte: orderSince },
      },
      select: {
        orderId: true,
        customerUserId: true,
        createdAt: true,
        customer: {
          select: {
            fullName: true,
            phone: true,
            email: true,
            district: true,
            address: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    });

    if (recentOrders.length === 0) return 0;

    const matchedMap = matchAbandonedDraftsToOrders(abandonedDrafts, recentOrders);
    if (matchedMap.size === 0) return 0;

    // Group draft IDs by matched orderId to minimize DB writes
    const idsByOrderId = new Map<string, string[]>();
    for (const [draftId, orderId] of matchedMap.entries()) {
      const group = idsByOrderId.get(orderId);
      if (group) group.push(draftId);
      else idsByOrderId.set(orderId, [draftId]);
    }

    let totalUpdated = 0;
    await Promise.all(
      Array.from(idsByOrderId.entries()).map(async ([orderId, draftIds]) => {
        const res = await prisma.draftCheckout.updateMany({
          where: {
            id: { in: draftIds },
            status: 'abandoned',
          },
          data: {
            status: 'converted',
            convertedOrderId: orderId,
          },
        });
        totalUpdated += res.count;
      })
    );

    return totalUpdated;
  } catch (error) {
    console.warn('[reconcileConvertedDraftCheckouts] Non-fatal error:', error);
    return 0;
  }
}

/**
 * Checks whether a matching order was JUST placed within a short race window (default 2 minutes).
 * Prevents a late-arriving onBlur / debounced saveDraftCheckoutAction call from creating a new
 * 'abandoned' draft immediately after the customer has already submitted their order.
 */
export async function hasRecentMatchingOrder(params: {
  customerUserId?: string | null;
  phone?: string | null;
  email?: string | null;
  withinMs?: number;
}): Promise<boolean> {
  try {
    const targetPhone = normalizePhoneKey(params.phone);
    const targetEmail = normalizeEmailKey(params.email);
    const targetUserId = params.customerUserId || null;

    if (!targetPhone && !targetEmail && !targetUserId) {
      return false;
    }

    const cutoff = new Date(Date.now() - (params.withinMs ?? RECENT_ORDER_DRAFT_GUARD_MS));
    const recentOrders = await prisma.order.findMany({
      where: {
        createdAt: { gte: cutoff },
      },
      select: {
        orderId: true,
        customerUserId: true,
        customer: {
          select: {
            phone: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    for (const ord of recentOrders) {
      if (targetUserId && ord.customerUserId && ord.customerUserId === targetUserId) {
        return true;
      }
      if (targetPhone && normalizePhoneKey(ord.customer?.phone) === targetPhone) {
        return true;
      }
      if (targetEmail && normalizeEmailKey(ord.customer?.email) === targetEmail) {
        return true;
      }
    }

    return false;
  } catch (error) {
    console.warn('[hasRecentMatchingOrder] Non-fatal error:', error);
    return false;
  }
}

/**
 * Marks matching abandoned DraftSignIn leads as converted (by sessionId, normalized phone, or email).
 */
export async function markMatchingDraftSignInsConverted(params: {
  sessionId?: string | null;
  phone?: string | null;
  email?: string | null;
}): Promise<number> {
  try {
    const targetPhone = normalizePhoneKey(params.phone);
    const targetEmail = normalizeEmailKey(params.email);

    const abandonedLeads = await prisma.draftSignIn.findMany({
      where: { status: 'abandoned' },
      select: {
        id: true,
        sessionId: true,
        phone: true,
        email: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
    });

    const matchedIds: string[] = [];
    for (const lead of abandonedLeads) {
      if (params.sessionId && lead.sessionId === params.sessionId) {
        matchedIds.push(lead.id);
        continue;
      }
      if (targetPhone && normalizePhoneKey(lead.phone) === targetPhone) {
        matchedIds.push(lead.id);
        continue;
      }
      if (targetEmail && normalizeEmailKey(lead.email) === targetEmail) {
        matchedIds.push(lead.id);
      }
    }

    if (matchedIds.length === 0) {
      if (params.sessionId) {
        const res = await prisma.draftSignIn.updateMany({
          where: { sessionId: params.sessionId, status: 'abandoned' },
          data: { status: 'converted' },
        });
        return res.count;
      }
      return 0;
    }

    const res = await prisma.draftSignIn.updateMany({
      where: { id: { in: matchedIds }, status: 'abandoned' },
      data: { status: 'converted' },
    });

    return res.count;
  } catch (error) {
    console.warn('[markMatchingDraftSignInsConverted] Non-fatal error:', error);
    return 0;
  }
}

/**
 * Reconciles abandoned DraftSignIn registration leads whose customer already has a CustomerUser account.
 */
export async function reconcileConvertedDraftSignIns(): Promise<number> {
  try {
    const abandonedRegs = await prisma.draftSignIn.findMany({
      where: { status: 'abandoned', type: 'register' },
      select: {
        id: true,
        phone: true,
        email: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    if (abandonedRegs.length === 0) return 0;

    const users = await prisma.customerUser.findMany({
      select: { phone: true, email: true },
      take: 5000,
    });

    if (users.length === 0) return 0;

    const userPhones = new Set<string>();
    const userEmails = new Set<string>();
    for (const u of users) {
      const pk = normalizePhoneKey(u.phone);
      const ek = normalizeEmailKey(u.email);
      if (pk) userPhones.add(pk);
      if (ek) userEmails.add(ek);
    }

    const matchedIds: string[] = [];
    for (const lead of abandonedRegs) {
      const pk = normalizePhoneKey(lead.phone);
      const ek = normalizeEmailKey(lead.email);
      if ((pk && userPhones.has(pk)) || (ek && userEmails.has(ek))) {
        matchedIds.push(lead.id);
      }
    }

    if (matchedIds.length === 0) return 0;

    const res = await prisma.draftSignIn.updateMany({
      where: { id: { in: matchedIds }, status: 'abandoned' },
      data: { status: 'converted' },
    });

    return res.count;
  } catch (error) {
    console.warn('[reconcileConvertedDraftSignIns] Non-fatal error:', error);
    return 0;
  }
}
