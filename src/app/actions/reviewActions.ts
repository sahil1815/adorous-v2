'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { verifyAdminSession } from '@/lib/adminAuth';
import { ensureReviewTables } from '@/lib/reviewsDb';
import { STORE_CONFIG } from '@/lib/storeConfig';
import { Review, ReviewStatus } from '@/types';

function formatPhoneForWhatsApp(phone?: string | null): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('0')) return `88${digits}`;
  return `880${digits}`;
}

function toFrontendReview(row: {
  id: string;
  productId: string;
  customerName: string;
  rating: number;
  comment: string;
  colorwayName: string | null;
  status: string;
  createdAt: Date;
}): Review {
  const validStatus: ReviewStatus =
    row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending';
  return {
    id: row.id,
    productId: row.productId,
    customerName: row.customerName,
    rating: row.rating,
    comment: row.comment,
    colorwayName: row.colorwayName ?? undefined,
    status: validStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Admin-only: generates or retrieves the single unique review invite link
 * for a delivered order, plus a ready-to-send WhatsApp deep link.
 */
export async function getOrCreateOrderReviewLink(orderRef: string): Promise<{
  success: boolean;
  reviewUrl?: string;
  whatsappUrl?: string;
  error?: string;
}> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    const ready = await ensureReviewTables();
    if (!ready) {
      return {
        success: false,
        error: 'Review database migration (20261216110000_add_product_reviews) has not been applied yet.',
      };
    }

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderRef }, { orderId: orderRef }],
      },
      include: {
        customer: true,
        reviewInvite: true,
      },
    });

    if (!order) {
      return { success: false, error: 'Order not found.' };
    }

    if (order.status !== 'delivered') {
      return {
        success: false,
        error: 'Review invitations can only be generated for delivered orders.',
      };
    }

    let token = order.reviewInvite?.token;
    if (!token) {
      token = crypto.randomBytes(24).toString('base64url');
      await prisma.orderReviewInvite.create({
        data: {
          orderId: order.id,
          token,
        },
      });
    }

    const reviewUrl = `${STORE_CONFIG.siteUrl}/review/${token}`;
    const firstName = (order.customer?.fullName || '').trim().split(/\s+/)[0] || 'there';
    const message =
      `Hello ${firstName}, thank you for ordering from ${STORE_CONFIG.brandName} (Order ${order.orderId}). ` +
      `Now that your parcel has been delivered, we would really appreciate your honest review — whether positive or critical — to help future shoppers:\n\n` +
      `${reviewUrl}`;

    const waPhone = formatPhoneForWhatsApp(order.customer?.phone);
    const whatsappUrl = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    return {
      success: true,
      reviewUrl,
      whatsappUrl,
    };
  } catch (err) {
    console.error('[getOrCreateOrderReviewLink] Error:', err);
    return { success: false, error: 'Failed to generate review link.' };
  }
}

export interface ReviewInviteItem {
  orderItemId: string;
  productId: string | null;
  productName: string;
  productSlug: string | null;
  productCategory: string | null;
  productImage: string;
  colorName: string;
  alreadyReviewed: boolean;
  existingStatus?: ReviewStatus;
  existingRating?: number;
}

export interface ReviewInviteData {
  valid: boolean;
  error?: string;
  orderNumber?: string;
  firstName?: string;
  deliveredAt?: string;
  items?: ReviewInviteItem[];
}

/**
 * Public: resolves a buyer review invite token safely (never exposes phone, email, or address).
 */
export async function getReviewInviteByToken(token: string): Promise<ReviewInviteData> {
  const cleanToken = (token || '').trim();
  if (!cleanToken || cleanToken.length < 16 || cleanToken.length > 128) {
    return { valid: false, error: 'Invalid review link.' };
  }

  try {
    const ready = await ensureReviewTables();
    if (!ready) {
      return { valid: false, error: 'Review system is currently unavailable.' };
    }

    const invite = await prisma.orderReviewInvite.findUnique({
      where: { token: cleanToken },
      include: {
        order: {
          include: {
            customer: { select: { fullName: true } },
            items: {
              include: {
                product: { select: { id: true, slug: true, category: true } },
              },
            },
            reviews: {
              select: {
                orderItemId: true,
                status: true,
                rating: true,
              },
            },
          },
        },
      },
    });

    if (!invite || !invite.order) {
      return { valid: false, error: 'This review link was not found or has expired.' };
    }

    if (invite.order.status !== 'delivered') {
      return {
        valid: false,
        error: 'Reviews can only be submitted once your order is marked as delivered.',
      };
    }

    const reviewByItem = new Map(
      invite.order.reviews.map((r) => [
        r.orderItemId,
        { status: r.status as ReviewStatus, rating: r.rating },
      ])
    );

    const firstName = (invite.order.customer?.fullName || 'Verified Buyer').trim().split(/\s+/)[0];

    return {
      valid: true,
      orderNumber: invite.order.orderId,
      firstName,
      deliveredAt: invite.order.updatedAt.toISOString(),
      items: invite.order.items.map((item) => {
        const existing = reviewByItem.get(item.id);
        return {
          orderItemId: item.id,
          productId: item.productId,
          productName: item.productName,
          productSlug: item.product?.slug ?? null,
          productCategory: item.product?.category ?? null,
          productImage: item.productImage,
          colorName: item.colorName || 'Standard',
          alreadyReviewed: Boolean(existing),
          existingStatus: existing?.status,
          existingRating: existing?.rating,
        };
      }),
    };
  } catch (err) {
    console.error('[getReviewInviteByToken] Error:', err);
    return { valid: false, error: 'Could not verify review link.' };
  }
}

/**
 * Public: records a verified buyer's review for a specific item on a delivered order.
 */
export async function submitVerifiedReview(input: {
  token: string;
  orderItemId: string;
  customerName: string;
  rating: number;
  comment: string;
}): Promise<{ success: boolean; error?: string }> {
  const cleanToken = (input.token || '').trim();
  const cleanOrderItemId = (input.orderItemId || '').trim();
  const cleanName = (input.customerName || '').trim().slice(0, 80);
  const cleanComment = (input.comment || '').trim().slice(0, 1500);
  const rating = Math.round(Number(input.rating));

  if (!cleanToken || !cleanOrderItemId) {
    return { success: false, error: 'Invalid review request.' };
  }
  if (cleanName.length < 2) {
    return { success: false, error: 'Please enter your display name (at least 2 characters).' };
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { success: false, error: 'Please select a star rating between 1 and 5.' };
  }
  if (cleanComment.length < 5) {
    return { success: false, error: 'Please write at least a few words about your item.' };
  }

  try {
    const ready = await ensureReviewTables();
    if (!ready) {
      return { success: false, error: 'Review system is currently unavailable.' };
    }

    const invite = await prisma.orderReviewInvite.findUnique({
      where: { token: cleanToken },
      include: {
        order: {
          include: {
            items: {
              include: {
                product: { select: { id: true, category: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!invite || !invite.order || invite.order.status !== 'delivered') {
      return { success: false, error: 'Only delivered orders are eligible for verified reviews.' };
    }

    const matchedItem = invite.order.items.find((i) => i.id === cleanOrderItemId);
    if (!matchedItem || !matchedItem.productId) {
      return { success: false, error: 'This product item could not be matched to your order.' };
    }

    const existing = await prisma.productReview.findUnique({
      where: { orderItemId: matchedItem.id },
    });
    if (existing) {
      return { success: false, error: 'A review has already been submitted for this item.' };
    }

    await prisma.productReview.create({
      data: {
        orderId: invite.order.id,
        orderItemId: matchedItem.id,
        productId: matchedItem.productId,
        customerName: cleanName,
        colorwayName: matchedItem.colorName || null,
        rating,
        comment: cleanComment,
        status: 'pending',
      },
    });

    if (matchedItem.product?.category && matchedItem.product?.slug) {
      revalidatePath(`/${matchedItem.product.category}/${matchedItem.product.slug}`);
    }
    revalidatePath('/admin/reviews');

    return { success: true };
  } catch (err) {
    console.error('[submitVerifiedReview] Error:', err);
    return { success: false, error: 'Failed to submit review. Please try again.' };
  }
}

/**
 * Public SSR helper: returns ONLY approved verified reviews for a product.
 */
export async function getApprovedProductReviews(productId: string): Promise<Review[]> {
  if (!productId || !process.env.DATABASE_URL) return [];

  try {
    const ready = await ensureReviewTables();
    if (!ready) return [];

    const rows = await prisma.productReview.findMany({
      where: {
        productId,
        status: 'approved',
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map(toFrontendReview);
  } catch {
    return [];
  }
}

export async function getAllApprovedReviews(): Promise<Review[]> {
  if (!process.env.DATABASE_URL) return [];

  try {
    const ready = await ensureReviewTables();
    if (!ready) return [];

    const rows = await prisma.productReview.findMany({
      where: { status: 'approved' },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map(toFrontendReview);
  } catch {
    return [];
  }
}

export interface AdminReviewItem extends Review {
  orderNumber: string;
  productName: string;
  productSlug: string;
  productCategory: string;
  productImage: string;
  moderationNote?: string | null;
}

/**
 * Admin-only: lists all verified buyer reviews for spam/abuse moderation.
 */
export async function getAdminReviews(): Promise<{
  success: boolean;
  reviews: AdminReviewItem[];
  error?: string;
}> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, reviews: [], error: 'Unauthorized' };
  }

  try {
    const ready = await ensureReviewTables();
    if (!ready) return { success: true, reviews: [] };

    const rows = await prisma.productReview.findMany({
      include: {
        order: { select: { orderId: true } },
        product: {
          select: { name: true, slug: true, category: true, featuredImage: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      reviews: rows.map((row) => ({
        ...toFrontendReview(row),
        orderNumber: row.order?.orderId || '',
        productName: row.product?.name || row.productId,
        productSlug: row.product?.slug || '',
        productCategory: row.product?.category || '',
        productImage: row.product?.featuredImage || '/images/hero/hero-still-life.jpg',
        moderationNote: row.moderationNote,
      })),
    };
  } catch (err) {
    console.error('[getAdminReviews] Error:', err);
    return { success: false, reviews: [], error: 'Failed to load reviews.' };
  }
}

/**
 * Admin-only: approve or reject a review (strictly for spam/abuse, never star rating).
 */
export async function moderateReviewAction(
  reviewId: string,
  status: ReviewStatus,
  moderationNote?: string
): Promise<{ success: boolean; error?: string }> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized' };
  }

  if (status !== 'approved' && status !== 'rejected' && status !== 'pending') {
    return { success: false, error: 'Invalid status.' };
  }

  try {
    const ready = await ensureReviewTables();
    if (!ready) return { success: false, error: 'Review tables unavailable.' };

    const updated = await prisma.productReview.update({
      where: { id: reviewId },
      data: {
        status,
        moderationNote: moderationNote ? moderationNote.trim().slice(0, 500) : null,
        moderatedAt: new Date(),
      },
      include: {
        product: { select: { category: true, slug: true } },
      },
    });

    if (updated.product?.category && updated.product?.slug) {
      revalidatePath(`/${updated.product.category}/${updated.product.slug}`);
    }
    revalidatePath('/admin/reviews');
    return { success: true };
  } catch (err) {
    console.error('[moderateReviewAction] Error:', err);
    return { success: false, error: 'Failed to update review status.' };
  }
}
