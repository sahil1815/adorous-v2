'use server';

import { prisma } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { verifyAdminSession } from '@/lib/adminAuth';
import {
  WelcomeOfferSettingsData,
  DEFAULT_WELCOME_OFFER_SETTINGS,
} from '@/data/newVisitorOffer';

function formatSettings(item: any): WelcomeOfferSettingsData {
  return {
    id: item.id || 'default',
    enabled: Boolean(item.enabled),
    offerMode: (item.offerMode === 'FIRST_VISIT_ONLY' ? 'FIRST_VISIT_ONLY' : 'EVERY_VISIT') as WelcomeOfferSettingsData['offerMode'],
    offerType: (item.offerType === 'DIRECT_DISCOUNT' ? 'DIRECT_DISCOUNT' : 'FLOATING_POPUP') as WelcomeOfferSettingsData['offerType'],
    discountReason: item.discountReason ? String(item.discountReason).trim() : DEFAULT_WELCOME_OFFER_SETTINGS.discountReason,
    discountPercent: Math.max(0, Math.min(100, Math.round(Number(item.discountPercent ?? DEFAULT_WELCOME_OFFER_SETTINGS.discountPercent)))),
    freeDelivery: Boolean(item.freeDelivery),
    delaySeconds: Number(item.delaySeconds ?? DEFAULT_WELCOME_OFFER_SETTINGS.delaySeconds),
    durationMinutes: Number(item.durationMinutes ?? DEFAULT_WELCOME_OFFER_SETTINGS.durationMinutes),
    maxDiscountAmount:
      item.maxDiscountAmount !== null && item.maxDiscountAmount !== undefined
        ? Math.round(Number(item.maxDiscountAmount))
        : null,
    minOrderAmount:
      item.minOrderAmount !== null && item.minOrderAmount !== undefined
        ? Math.round(Number(item.minOrderAmount))
        : null,
    welcomeTitle: item.welcomeTitle || DEFAULT_WELCOME_OFFER_SETTINGS.welcomeTitle,
    welcomeSubtext: item.welcomeSubtext || DEFAULT_WELCOME_OFFER_SETTINGS.welcomeSubtext,
    ctaButtonText: item.ctaButtonText || DEFAULT_WELCOME_OFFER_SETTINGS.ctaButtonText,
    skipButtonText: item.skipButtonText || DEFAULT_WELCOME_OFFER_SETTINGS.skipButtonText,
    timerLabel: item.timerLabel || DEFAULT_WELCOME_OFFER_SETTINGS.timerLabel,
    badgeText: item.badgeText || DEFAULT_WELCOME_OFFER_SETTINGS.badgeText,
    updatedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : undefined,
  };
}

/**
 * Self-healing schema migration: Ensures offerType, discountReason, and freeDelivery exist
 * in the active database engine (MySQL or PostgreSQL) without crashing.
 */
async function ensureOfferColumns(): Promise<void> {
  try {
    // MySQL attempts
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`WelcomeOfferSettings\` ADD COLUMN \`offerType\` VARCHAR(191) NOT NULL DEFAULT 'FLOATING_POPUP'`
    );
  } catch {}
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`WelcomeOfferSettings\` ADD COLUMN \`discountReason\` VARCHAR(191) NOT NULL DEFAULT 'Special Storewide Offer'`
    );
  } catch {}
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`WelcomeOfferSettings\` ADD COLUMN \`freeDelivery\` TINYINT(1) NOT NULL DEFAULT 0`
    );
  } catch {}

  try {
    // PostgreSQL attempts
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "WelcomeOfferSettings" ADD COLUMN IF NOT EXISTS "offerType" TEXT NOT NULL DEFAULT 'FLOATING_POPUP'`
    );
  } catch {}
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "WelcomeOfferSettings" ADD COLUMN IF NOT EXISTS "discountReason" TEXT NOT NULL DEFAULT 'Special Storewide Offer'`
    );
  } catch {}
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "WelcomeOfferSettings" ADD COLUMN IF NOT EXISTS "freeDelivery" BOOLEAN NOT NULL DEFAULT false`
    );
  } catch {}
}

export async function getWelcomeOfferSettings(): Promise<WelcomeOfferSettingsData> {
  try {
    if (!prisma.welcomeOfferSettings) {
      return DEFAULT_WELCOME_OFFER_SETTINGS;
    }

    let existing: any = null;
    try {
      existing = await prisma.welcomeOfferSettings.findUnique({
        where: { id: 'default' },
      });
    } catch (readErr: any) {
      // If column is missing in DB, run self-healing schema migration and retry once
      if (
        String(readErr).includes('Unknown column') ||
        String(readErr).includes('does not exist') ||
        String(readErr).includes('offerType') ||
        String(readErr).includes('discountReason') ||
        String(readErr).includes('freeDelivery')
      ) {
        console.warn('[getWelcomeOfferSettings] Missing column detected, running auto-migration...');
        await ensureOfferColumns();
        existing = await prisma.welcomeOfferSettings.findUnique({
          where: { id: 'default' },
        });
      } else {
        throw readErr;
      }
    }

    if (existing) {
      return formatSettings(existing);
    }

    // Initialize with defaults if table is empty
    const created = await prisma.welcomeOfferSettings.create({
      data: {
        id: 'default',
        enabled: DEFAULT_WELCOME_OFFER_SETTINGS.enabled,
        offerMode: DEFAULT_WELCOME_OFFER_SETTINGS.offerMode,
        offerType: DEFAULT_WELCOME_OFFER_SETTINGS.offerType,
        discountReason: DEFAULT_WELCOME_OFFER_SETTINGS.discountReason,
        discountPercent: DEFAULT_WELCOME_OFFER_SETTINGS.discountPercent,
        freeDelivery: DEFAULT_WELCOME_OFFER_SETTINGS.freeDelivery,
        delaySeconds: DEFAULT_WELCOME_OFFER_SETTINGS.delaySeconds,
        durationMinutes: DEFAULT_WELCOME_OFFER_SETTINGS.durationMinutes,
        maxDiscountAmount: DEFAULT_WELCOME_OFFER_SETTINGS.maxDiscountAmount,
        minOrderAmount: DEFAULT_WELCOME_OFFER_SETTINGS.minOrderAmount,
        welcomeTitle: DEFAULT_WELCOME_OFFER_SETTINGS.welcomeTitle,
        welcomeSubtext: DEFAULT_WELCOME_OFFER_SETTINGS.welcomeSubtext,
        ctaButtonText: DEFAULT_WELCOME_OFFER_SETTINGS.ctaButtonText,
        skipButtonText: DEFAULT_WELCOME_OFFER_SETTINGS.skipButtonText,
        timerLabel: DEFAULT_WELCOME_OFFER_SETTINGS.timerLabel,
        badgeText: DEFAULT_WELCOME_OFFER_SETTINGS.badgeText,
      },
    });

    return formatSettings(created);
  } catch (error) {
    console.error('[getWelcomeOfferSettings] Error reading settings from database:', error);
    return DEFAULT_WELCOME_OFFER_SETTINGS;
  }
}

export async function updateWelcomeOfferSettings(
  input: Partial<Omit<WelcomeOfferSettingsData, 'id' | 'updatedAt'>>
): Promise<{ success: boolean; settings?: WelcomeOfferSettingsData; error?: string }> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  const runUpsert = async () => {
    return await prisma.welcomeOfferSettings.upsert({
      where: { id: 'default' },
      update: {
        enabled: input.enabled ?? undefined,
        offerMode: input.offerMode ?? undefined,
        offerType: input.offerType ?? undefined,
        discountReason: input.discountReason !== undefined ? String(input.discountReason).trim() : undefined,
        discountPercent: input.discountPercent !== undefined ? Math.max(0, Math.min(100, Math.round(Number(input.discountPercent)))) : undefined,
        freeDelivery: input.freeDelivery !== undefined ? Boolean(input.freeDelivery) : undefined,
        delaySeconds: input.delaySeconds !== undefined ? Math.max(0, Math.round(Number(input.delaySeconds))) : undefined,
        durationMinutes: input.durationMinutes !== undefined ? Math.max(1, Math.round(Number(input.durationMinutes))) : undefined,
        maxDiscountAmount: input.maxDiscountAmount !== undefined ? (input.maxDiscountAmount === null ? null : Math.round(Number(input.maxDiscountAmount))) : undefined,
        minOrderAmount: input.minOrderAmount !== undefined ? (input.minOrderAmount === null ? null : Math.round(Number(input.minOrderAmount))) : undefined,
        welcomeTitle: input.welcomeTitle ?? undefined,
        welcomeSubtext: input.welcomeSubtext ?? undefined,
        ctaButtonText: input.ctaButtonText ?? undefined,
        skipButtonText: input.skipButtonText ?? undefined,
        timerLabel: input.timerLabel ?? undefined,
        badgeText: input.badgeText ?? undefined,
      },
      create: {
        id: 'default',
        enabled: input.enabled ?? DEFAULT_WELCOME_OFFER_SETTINGS.enabled,
        offerMode: input.offerMode ?? DEFAULT_WELCOME_OFFER_SETTINGS.offerMode,
        offerType: input.offerType ?? DEFAULT_WELCOME_OFFER_SETTINGS.offerType,
        discountReason: input.discountReason !== undefined ? String(input.discountReason).trim() : DEFAULT_WELCOME_OFFER_SETTINGS.discountReason,
        discountPercent: input.discountPercent !== undefined ? Math.max(0, Math.min(100, Math.round(Number(input.discountPercent)))) : DEFAULT_WELCOME_OFFER_SETTINGS.discountPercent,
        freeDelivery: input.freeDelivery !== undefined ? Boolean(input.freeDelivery) : DEFAULT_WELCOME_OFFER_SETTINGS.freeDelivery,
        delaySeconds: input.delaySeconds !== undefined ? Math.max(0, Math.round(Number(input.delaySeconds))) : DEFAULT_WELCOME_OFFER_SETTINGS.delaySeconds,
        durationMinutes: input.durationMinutes !== undefined ? Math.max(1, Math.round(Number(input.durationMinutes))) : DEFAULT_WELCOME_OFFER_SETTINGS.durationMinutes,
        maxDiscountAmount: input.maxDiscountAmount !== undefined ? input.maxDiscountAmount : DEFAULT_WELCOME_OFFER_SETTINGS.maxDiscountAmount,
        minOrderAmount: input.minOrderAmount !== undefined ? input.minOrderAmount : DEFAULT_WELCOME_OFFER_SETTINGS.minOrderAmount,
        welcomeTitle: input.welcomeTitle ?? DEFAULT_WELCOME_OFFER_SETTINGS.welcomeTitle,
        welcomeSubtext: input.welcomeSubtext ?? DEFAULT_WELCOME_OFFER_SETTINGS.welcomeSubtext,
        ctaButtonText: input.ctaButtonText ?? DEFAULT_WELCOME_OFFER_SETTINGS.ctaButtonText,
        skipButtonText: input.skipButtonText ?? DEFAULT_WELCOME_OFFER_SETTINGS.skipButtonText,
        timerLabel: input.timerLabel ?? DEFAULT_WELCOME_OFFER_SETTINGS.timerLabel,
        badgeText: input.badgeText ?? DEFAULT_WELCOME_OFFER_SETTINGS.badgeText,
      },
    });
  };

  try {
    let updated: any = null;
    try {
      updated = await runUpsert();
    } catch (upsertErr: any) {
      if (
        String(upsertErr).includes('Unknown column') ||
        String(upsertErr).includes('does not exist') ||
        String(upsertErr).includes('offerType') ||
        String(upsertErr).includes('discountReason') ||
        String(upsertErr).includes('freeDelivery')
      ) {
        console.warn('[updateWelcomeOfferSettings] Column missing, auto-migrating and retrying...');
        await ensureOfferColumns();
        updated = await runUpsert();
      } else {
        throw upsertErr;
      }
    }

    try {
      revalidatePath('/admin/welcome-offer');
      revalidatePath('/api/welcome-offer');
      revalidatePath('/');
      revalidatePath('/checkout');
    } catch {}

    return { success: true, settings: formatSettings(updated) };
  } catch (error) {
    console.error('[updateWelcomeOfferSettings] Error updating settings:', error);
    return { success: false, error: String(error) };
  }
}
