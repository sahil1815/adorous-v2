'use server';

import { prisma } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { notifyIndexNow } from '@/lib/indexNow';
import {
  deductStockInventory,
  deductStockInventoryInTx,
  restoreStockInventoryInTx,
  isStockRestoredOrderStatus,
  InsufficientStockError,
  AffectedStockProduct,
} from '@/lib/inventoryStock';

const VALID_ORDER_STATUSES = [
  'pending',
  'verified',
  'packaging',
  'handed_to_courier',
  'delivered',
  'returned',
  'cancelled',
] as const;

export interface UpdateOrderStatusResult {
  success: boolean;
  error?: string;
  previousStatus?: string;
  status?: string;
  stockAdjustment?: 'restored' | 'deducted' | 'none';
  adjustedUnits?: number;
  affectedProductIds?: string[];
}

function revalidateStockAffectedPaths(affectedProducts: AffectedStockProduct[] = []) {
  try {
    revalidatePath('/admin');
    revalidatePath('/admin/inventory');
    revalidatePath('/track-order');
    revalidatePath('/account/orders');

    if (affectedProducts.length > 0) {
      revalidatePath('/shop');
      revalidatePath('/');
      revalidatePath('/collections');
      revalidatePath('/lookbook');
      revalidatePath('/pricing');

      const seenCategories = new Set<string>();
      const seenSlugs = new Set<string>();
      for (const product of affectedProducts) {
        if (product.category && !seenCategories.has(product.category)) {
          seenCategories.add(product.category);
          revalidatePath(`/${product.category}`);
        }
        if (product.category && product.slug) {
          const slugPath = `/${product.category}/${product.slug}`;
          if (!seenSlugs.has(slugPath)) {
            seenSlugs.add(slugPath);
            revalidatePath(slugPath);
          }
        }
      }
      void notifyIndexNow([
        ...Array.from(seenCategories).map((c) => `/${c}`),
        ...Array.from(seenSlugs),
        '/shop',
        '/pricing',
      ]);
    }
  } catch {}
}
import { getWelcomeOfferSettings } from './welcomeOfferActions';
import { getPaymentSettings } from './paymentSettingsActions';
import { generateNextOrderId } from '@/lib/orderId';
import { verifyAdminSession } from '@/lib/adminAuth';
import { getCustomerSessionFromCookie } from '@/lib/customerAuth';
import { captureMetaRequestContext, sendMetaCapiEvent } from '@/lib/metaCapi';
import { markMatchingDraftCheckoutsConverted } from '@/lib/draftConversion';
import { PRODUCTS } from '@/data/catalogue';

export async function createOrder(orderData: any) {
  try {
    const [adminSession, customerSession] = await Promise.all([
      verifyAdminSession(),
      getCustomerSessionFromCookie(),
    ]);
    const isAdminCaller = Boolean(adminSession);

    // 0. Basic payload & customer field validation
    if (!orderData || !Array.isArray(orderData.items) || orderData.items.length === 0) {
      return { success: false, error: 'Your shopping bag is empty.' };
    }
    if (orderData.items.length > 50) {
      return { success: false, error: 'Order exceeds maximum distinct items limit (50).' };
    }

    const rawCustomer = orderData.customer || {};
    const customerFullName = String(rawCustomer.fullName || '').trim().slice(0, 120);
    const customerPhone = String(rawCustomer.phone || '').trim().slice(0, 32);
    const customerEmail = rawCustomer.email ? String(rawCustomer.email).trim().slice(0, 160) : null;
    const customerAddress = String(rawCustomer.address || '').trim().slice(0, 500);
    const customerDistrict = String(rawCustomer.district || '').trim().slice(0, 100);
    const customerGiftNote = rawCustomer.giftNote ? String(rawCustomer.giftNote).trim().slice(0, 500) : null;
    const customerWhatsappUpdates = Boolean(rawCustomer.whatsappUpdates ?? true);

    if (!customerFullName || !customerPhone || !customerAddress || !customerDistrict) {
      return {
        success: false,
        error: 'Please provide your full name, phone number, delivery district, and full address.',
      };
    }

    // 1. Authoritative price recalculation & stock validation from database (with static catalogue fallback)
    const itemProductIds = orderData.items
      .map((i: any) => (typeof i?.product?.id === 'string' ? i.product.id.trim() : ''))
      .filter(Boolean);
    const itemProductSlugs = orderData.items
      .map((i: any) => (typeof i?.product?.slug === 'string' ? i.product.slug.trim().toLowerCase() : ''))
      .filter(Boolean);

    let authoritativeCompareSubtotal = 0;
    let authoritativeSellingSubtotal = 0;
    const authoritativeItems: Array<{ sell: number; comparePrice: number; qty: number }> = [];
    type CatalogueLookupProduct = {
      id: string;
      slug?: string;
      name: string;
      featuredImage?: string;
      price: number;
      originalPrice?: number | null;
      inStock: boolean;
      isHidden?: boolean;
      stockQty: number | null;
      colorways: any[];
      hasSetPricing?: boolean;
      setTiers?: any;
    };
    const dbProductMap = new Map<string, CatalogueLookupProduct>();
    const dbProductSlugMap = new Map<string, CatalogueLookupProduct>();

    if (itemProductIds.length > 0 || itemProductSlugs.length > 0) {
      try {
        const orFilters: any[] = [];
        if (itemProductIds.length > 0) orFilters.push({ id: { in: itemProductIds } });
        if (itemProductSlugs.length > 0) orFilters.push({ slug: { in: itemProductSlugs } });
        const dbProducts = await prisma.product.findMany({
          where: { OR: orFilters },
          select: {
            id: true,
            slug: true,
            name: true,
            featuredImage: true,
            price: true,
            originalPrice: true,
            inStock: true,
            isHidden: true,
            stockQty: true,
            colorways: true,
            hasSetPricing: true,
            setTiers: true,
          },
        });
        for (const p of dbProducts) {
          dbProductMap.set(p.id, p);
          if (p.slug) dbProductSlugMap.set(p.slug.toLowerCase(), p);
        }
      } catch (dbErr) {
        console.warn('[createOrder] Warning fetching product prices from DB:', dbErr);
      }
    }

    const resolveAuthoritativeProduct = (item: any): CatalogueLookupProduct | null => {
      const reqId = typeof item?.product?.id === 'string' ? item.product.id.trim() : '';
      const reqSlug = typeof item?.product?.slug === 'string' ? item.product.slug.trim().toLowerCase() : '';
      if (reqId && dbProductMap.has(reqId)) return dbProductMap.get(reqId)!;
      if (reqSlug && dbProductSlugMap.has(reqSlug)) return dbProductSlugMap.get(reqSlug)!;

      const staticMatch = PRODUCTS.find(
        (p) => (reqId && p.id === reqId) || (reqSlug && p.slug.toLowerCase() === reqSlug)
      );
      if (!staticMatch) return null;
      return {
        id: staticMatch.id,
        slug: staticMatch.slug,
        name: staticMatch.name,
        featuredImage: staticMatch.featuredImage,
        price: staticMatch.price,
        originalPrice: staticMatch.originalPrice ?? null,
        inStock: staticMatch.inStock !== false,
        isHidden: Boolean(staticMatch.isHidden),
        stockQty: (staticMatch as any).stockQty ?? null,
        colorways: staticMatch.colorways || [],
        hasSetPricing: Boolean((staticMatch as any).hasSetPricing),
        setTiers: (staticMatch as any).setTiers || [],
      };
    };

    const resolvedOrderItems: Array<{
      item: any;
      authProd: CatalogueLookupProduct | null;
      unitComparePrice: number;
      unitSellPrice: number;
      qty: number;
    }> = [];

    // Server-side strict Catalogue Existence & Out of Stock verification
    for (const item of orderData.items) {
      const authProd = resolveAuthoritativeProduct(item);

      // Never fall back to client-supplied prices for unknown product IDs on public checkout
      if (!authProd && !isAdminCaller) {
        return {
          success: false,
          error: 'One or more items in your bag could not be verified in our catalogue. Please remove invalid items and try again.',
        };
      }

      if (authProd && authProd.isHidden && !isAdminCaller) {
        return {
          success: false,
          error: `"${authProd.name}" is currently unavailable for purchase.`,
        };
      }

      const rawQty = Math.floor(Number(item?.quantity) || 1);
      const qty = Math.min(50, Math.max(1, rawQty));

      if (authProd) {
        const isProductOos = authProd.inStock === false || (authProd.stockQty !== null && authProd.stockQty <= 0);
        const matchingColor = item.selectedColor
          ? authProd.colorways?.find(
              (c: any) =>
                (c.id && item.selectedColor.id && c.id.toLowerCase() === item.selectedColor.id.toLowerCase()) ||
                (c.colorId && item.selectedColor.colorId && c.colorId.toLowerCase() === item.selectedColor.colorId.toLowerCase()) ||
                (c.name && item.selectedColor.name && c.name.toLowerCase() === item.selectedColor.name.toLowerCase())
            )
          : null;
        const isColorOos = matchingColor && matchingColor.inStock === false;

        if (isProductOos || isColorOos) {
          return {
            success: false,
            error: `"${authProd.name || item.product?.name || 'A selected piece'}" is currently SOLD OUT. Please remove it from your bag to proceed.`,
          };
        }

        if (!isAdminCaller && authProd.stockQty !== null && qty > authProd.stockQty) {
          return {
            success: false,
            error: `Only ${authProd.stockQty} unit${authProd.stockQty === 1 ? '' : 's'} of "${authProd.name}" currently remain in stock.`,
          };
        }
      }

      let orig = authProd ? authProd.originalPrice : item.product?.originalPrice;
      let sell = authProd ? Math.round(Number(authProd.price)) : Math.max(0, Math.round(Number(item.product?.price)) || 0);

      // Check for set tier pricing
      const parsedTiers = Array.isArray(authProd?.setTiers)
        ? authProd!.setTiers
        : typeof authProd?.setTiers === 'string'
        ? (() => {
            try {
              return JSON.parse(authProd.setTiers);
            } catch {
              return [];
            }
          })()
        : [];
      if (authProd?.hasSetPricing && Array.isArray(parsedTiers) && item.selectedSet) {
        const matchingTier = parsedTiers.find(
          (t: any) => t.name === item.selectedSet || t.id === item.selectedSet
        );
        if (matchingTier && matchingTier.price) {
          sell = Math.round(Number(matchingTier.price));
          if (matchingTier.originalPrice) {
            orig = Math.round(Number(matchingTier.originalPrice));
          }
        }
      }

      const comparePrice = orig && Number(orig) > sell ? Math.round(Number(orig)) : sell;

      authoritativeCompareSubtotal += comparePrice * qty;
      authoritativeSellingSubtotal += sell * qty;
      authoritativeItems.push({ sell, comparePrice, qty });
      resolvedOrderItems.push({
        item,
        authProd,
        unitComparePrice: comparePrice,
        unitSellPrice: sell,
        qty,
      });
    }

    const storeDiscountAmount = Math.max(0, authoritativeCompareSubtotal - authoritativeSellingSubtotal);

    // 2. Authoritative shipping fee validation based on destination district
    const districtRaw = String(orderData.customer?.district || '').trim().toLowerCase();
    const isDhakaMetro = districtRaw.includes('dhaka');
    let validatedShippingFee = isDhakaMetro ? 80 : 130;

    // Free delivery threshold: 2000 BDT based on selling subtotal
    if (authoritativeSellingSubtotal >= 2000) {
      validatedShippingFee = 0;
    }

    // 3. Authoritative coupon / discount validation
    let validatedDiscountAmount = 0;
    let validatedCouponCode: string | undefined = orderData.couponCode ? String(orderData.couponCode).trim() : undefined;

    if (validatedCouponCode === 'NEW_VISITOR') {
      try {
        const settings = await getWelcomeOfferSettings();
        if (settings.enabled) {
          if (settings.minOrderAmount && authoritativeSellingSubtotal < settings.minOrderAmount) {
            validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
            validatedDiscountAmount = storeDiscountAmount;
          } else {
            const pct = Math.max(0, Number(settings.discountPercent ?? 0));
            if (pct > 0) {
              let computedDiscount = 0;
              for (const item of authoritativeItems) {
                const targetPrice = Math.round(item.comparePrice * (1 - pct / 100));
                const effectiveTargetPrice = Math.min(item.sell, targetPrice);
                if (item.comparePrice > effectiveTargetPrice) {
                  computedDiscount += (item.comparePrice - effectiveTargetPrice) * item.qty;
                }
              }
              computedDiscount = Math.round(computedDiscount);
              const maxDisc =
                settings.maxDiscountAmount !== null &&
                settings.maxDiscountAmount !== undefined &&
                settings.maxDiscountAmount > 0
                  ? settings.maxDiscountAmount
                  : null;
              validatedDiscountAmount =
                maxDisc !== null
                  ? Math.max(storeDiscountAmount, Math.min(computedDiscount, maxDisc))
                  : computedDiscount;
            } else {
              // Free-delivery-only offer (0% discount): preserve any existing product store discount
              validatedDiscountAmount = storeDiscountAmount;
            }

            if (settings.freeDelivery) {
              validatedShippingFee = 0;
            }
          }
        } else {
          validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
          validatedDiscountAmount = storeDiscountAmount;
        }
      } catch (err) {
        console.error('[createOrder] Error validating NEW_VISITOR discount on server:', err);
        validatedDiscountAmount = storeDiscountAmount;
      }
    } else if (validatedCouponCode && validatedCouponCode !== 'STORE_DISCOUNT') {
      const upperCode = validatedCouponCode.toUpperCase();
      let couponSavings = 0;

      if (upperCode === 'EID2026') {
        const eidExpiry = new Date('2026-05-15T23:59:59.000Z');
        if (Date.now() <= eidExpiry.getTime() && authoritativeSellingSubtotal >= 2000) {
          couponSavings = Math.min(Math.round(authoritativeSellingSubtotal * 0.15), 800);
          validatedCouponCode = 'EID2026';
        } else {
          validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
        }
      } else if (upperCode === 'FIRST10') {
        if (authoritativeSellingSubtotal >= 1000) {
          couponSavings = Math.min(Math.round(authoritativeSellingSubtotal * 0.10), 500);
          validatedCouponCode = 'FIRST10';
        } else {
          validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
        }
      } else if (upperCode === 'ROYAL500') {
        if (authoritativeSellingSubtotal >= 3500) {
          couponSavings = 500;
          validatedCouponCode = 'ROYAL500';
        } else {
          validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
        }
      } else if (upperCode === 'FREESHIP') {
        validatedShippingFee = 0;
        couponSavings = 0;
        validatedCouponCode = 'FREESHIP';
      } else if (isAdminCaller) {
        // Only authenticated admins creating/importing manual orders may supply a custom voucher discount
        const claimed = Math.max(0, (Number(orderData.discountAmount) || 0) - storeDiscountAmount);
        if (claimed > 0 && claimed <= Math.round(authoritativeSellingSubtotal * 0.3)) {
          couponSavings = claimed;
        } else {
          validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
        }
      } else {
        // Never trust unknown/unverified coupon discounts from public browser clients
        validatedCouponCode = storeDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined;
      }
      validatedDiscountAmount = storeDiscountAmount + couponSavings;
    } else {
      // Store discount or no coupon: difference between compare subtotal and selling subtotal
      validatedDiscountAmount = storeDiscountAmount;
      if (storeDiscountAmount > 0) {
        validatedCouponCode = 'STORE_DISCOUNT';
      } else {
        validatedCouponCode = undefined;
      }
    }

    // Determine Payment Mode & Online Payment Handling
    const isOnlinePayment =
      orderData.paymentMethod === 'bkash' ||
      orderData.paymentMethod === 'online' ||
      (typeof orderData.paymentMethod === 'string' &&
        orderData.paymentMethod.toLowerCase().includes('online'));

    const finalPaymentMethod = isOnlinePayment ? 'Online Payment (bKash/Nagad)' : 'Cash on Delivery';
    let finalTransactionId: string | null = null;
    let finalOnlineDiscountAmount: number | null = null;
    let finalCodAmount = 0;
    const finalPaymentStatus = 'pending';

    if (isOnlinePayment) {
      const rawTrxId = typeof orderData.transactionId === 'string' ? orderData.transactionId.trim().slice(0, 64) : '';
      if (!rawTrxId) {
        return {
          success: false,
          error: 'Please provide a valid bKash or Nagad Transaction ID to complete your order.',
        };
      }
      finalTransactionId = rawTrxId;

      // Validate and apply online discount amount from authoritative settings
      try {
        const paymentSettings = await getPaymentSettings();
        if (paymentSettings.enabled && paymentSettings.onlineDiscountAmount > 0) {
          finalOnlineDiscountAmount = paymentSettings.onlineDiscountAmount;
        }
      } catch (err) {
        console.error('[createOrder] Error fetching payment settings:', err);
      }
    }

    // Authoritative grand total calculation ensuring mathematical harmony:
    // subtotal - discountAmount - onlineDiscount + shippingFee === grandTotal
    const onlineDisc = Number(finalOnlineDiscountAmount) || 0;
    let validatedGrandTotal = Math.max(
      0,
      Math.round(authoritativeCompareSubtotal - validatedDiscountAmount - onlineDisc + validatedShippingFee)
    );

    if (isOnlinePayment) {
      finalCodAmount = 0;
    } else {
      finalCodAmount = validatedGrandTotal;
    }

    // Generate authoritative server-side continuous order ID (AF-YYYY-10001, AF-YYYY-10002, ...)
    // Only authenticated admins importing legacy records may specify AF-LEG-* IDs or staff fields
    let finalOrderId: string;
    if (isAdminCaller && orderData.orderId && String(orderData.orderId).startsWith('AF-LEG-')) {
      finalOrderId = String(orderData.orderId).trim().slice(0, 40);
    } else {
      finalOrderId = await generateNextOrderId();
    }

    const resolvedCustomerUserId = isAdminCaller
      ? (typeof orderData.customerUserId === 'string' && orderData.customerUserId.trim() ? orderData.customerUserId.trim() : (customerSession?.sub || null))
      : (customerSession?.sub || null);

    const resolvedStatus =
      isAdminCaller &&
      typeof orderData.status === 'string' &&
      (VALID_ORDER_STATUSES as readonly string[]).includes(orderData.status)
        ? orderData.status
        : 'pending';

    const resolvedCourierPartner =
      isAdminCaller && typeof orderData.courierPartner === 'string'
        ? orderData.courierPartner.trim().slice(0, 80) || null
        : null;

    const resolvedInternalNotes =
      isAdminCaller && typeof orderData.internalNotes === 'string'
        ? orderData.internalNotes.trim().slice(0, 1000) || null
        : null;

    const order = await prisma.order.create({
      data: {
        orderId: finalOrderId,
        customerUserId: resolvedCustomerUserId,
        status: resolvedStatus,
        courierPartner: resolvedCourierPartner,
        paymentMethod: finalPaymentMethod,
        transactionId: finalTransactionId,
        paymentStatus: finalPaymentStatus,
        onlineDiscountAmount: finalOnlineDiscountAmount,
        codAmount: finalCodAmount,
        subtotal: authoritativeCompareSubtotal,
        shippingFee: validatedShippingFee,
        discountAmount: validatedDiscountAmount > 0 ? validatedDiscountAmount : null,
        couponCode: validatedCouponCode || null,
        grandTotal: validatedGrandTotal,
        internalNotes: resolvedInternalNotes,
        customer: {
          create: {
            fullName: customerFullName,
            phone: customerPhone,
            email: customerEmail,
            address: customerAddress,
            district: customerDistrict,
            giftNote: customerGiftNote,
            whatsappUpdates: customerWhatsappUpdates,
          },
        },
        items: {
          create: resolvedOrderItems.map(({ item, authProd, unitComparePrice, qty }) => {
            const dbBackedId = authProd && dbProductMap.has(authProd.id) ? authProd.id : null;
            return {
              productId: dbBackedId,
              productName: (authProd?.name || String(item.product?.name || 'Jewelry item')).slice(0, 200),
              productImage: String(authProd?.featuredImage || item.product?.featuredImage || '').slice(0, 500),
              price: unitComparePrice,
              quantity: qty,
              colorName: String(
                item.selectedColor?.name ||
                  (typeof item.selectedColor === 'string' ? item.selectedColor : 'Standard')
              ).slice(0, 80),
              colorHex: String(item.selectedColor?.hex || '#C5A880').slice(0, 20),
              selectedSize: item.selectedSize
                ? String(item.selectedSize).slice(0, 120)
                : Array.isArray(item.selectedSizes)
                ? item.selectedSizes.join(', ').slice(0, 120)
                : null,
              selectedSet: item.selectedSet ? String(item.selectedSet).trim().slice(0, 100) : null,
              customNote: item.customNote ? String(item.customNote).trim().slice(0, 300) : null,
            };
          }),
        },
      },
      include: {
        customer: true,
        items: true,
      },
    });
    
    // Deduct stock for tracked products (atomic, safe for concurrent orders)
    const stockResult = await deductStockInventory(
      order.items.map((item) => ({
        productId: item.productId ?? null,
        quantity: item.quantity,
      }))
    );

    // Server-side atomic conversion of matching DraftCheckout leads (current session + earlier partial sessions)
    await markMatchingDraftCheckoutsConverted({
      orderId: finalOrderId,
      sessionId: typeof orderData.draftSessionId === 'string' ? orderData.draftSessionId : null,
      customerUserId: resolvedCustomerUserId,
      phone: customerPhone,
      email: customerEmail,
      fullName: customerFullName,
      district: customerDistrict,
      address: customerAddress,
      orderCreatedAt: order.createdAt,
    });

    // Dispatch server-side Meta Conversions API (CAPI) Purchase event via Next.js after()
    // so the request completes cleanly without blocking checkout response or dropping the fetch
    try {
      const metaRequestContext = await captureMetaRequestContext();
      const resolvedExternalId =
        resolvedCustomerUserId ||
        orderData.fbExternalId ||
        metaRequestContext.externalIdCookie ||
        orderData.draftSessionId ||
        undefined;

      const capiParams = {
        eventName: 'Purchase',
        eventId: finalOrderId, // Exact match with browser pixel trackFbEvent eventID
        eventSourceUrl: metaRequestContext.referer || 'https://adorousfashion.store/checkout',
        requestContext: metaRequestContext,
        userData: {
          fullName: orderData.customer?.fullName,
          phone: orderData.customer?.phone,
          email: orderData.customer?.email,
          district: orderData.customer?.district,
          country: 'bd',
          externalId: resolvedExternalId,
          fbp: orderData.fbp || undefined,
          fbc: orderData.fbc || undefined,
        },
        customData: {
          currency: 'BDT',
          value: validatedGrandTotal,
          order_id: finalOrderId,
          content_type: 'product',
          content_ids: order.items.map((i) => i.productId || i.productName).filter(Boolean) as string[],
          num_items: order.items.reduce((sum, i) => sum + i.quantity, 0),
          contents: order.items.map((i) => ({
            id: i.productId || i.productName,
            quantity: i.quantity,
            item_price: i.price,
          })),
        },
      };

      after(async () => {
        const capiResult = await sendMetaCapiEvent(capiParams);
        if (!capiResult.success) {
          console.warn('[createOrder] Meta CAPI Purchase dispatch warning:', capiResult.error);
        }
      });
    } catch (capiError) {
      console.warn('[createOrder] Meta CAPI scheduling error:', capiError);
    }

    revalidateStockAffectedPaths(stockResult.affectedProducts || []);
    try {
      revalidatePath('/admin/drafts');
    } catch {}
    return { success: true, order };
  } catch (error) {
    console.error("Failed to create order:", error);
    return { success: false, error: String(error) };
  }
}

export async function getOrders() {
  const session = await verifyAdminSession();
  if (!session) {
    return [];
  }

  const maxRetries = 3;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
        return [];
      }
      const dbOrders = await prisma.order.findMany({
        include: {
          customer: true,
          items: {
            include: {
              product: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return dbOrders.map(order => ({
        orderId: order.orderId,
        createdAt: order.createdAt.toISOString(),
        status: order.status,
        courierPartner: order.courierPartner,
        consignmentId: order.consignmentId,
        customer: order.customer ? {
          fullName: order.customer.fullName,
          phone: order.customer.phone,
          email: order.customer.email || undefined,
          address: order.customer.address,
          district: order.customer.district,
          giftNote: order.customer.giftNote || undefined,
          whatsappUpdates: order.customer.whatsappUpdates,
        } : {
          fullName: 'Unknown',
          phone: '',
          address: '',
          district: '',
          whatsappUpdates: false,
        },
        paymentMethod: order.paymentMethod,
        transactionId: (order as any).transactionId || null,
        paymentStatus: ((order as any).paymentStatus || 'pending') as 'pending' | 'verified' | 'fake',
        onlineDiscountAmount: (order as any).onlineDiscountAmount || undefined,
        codAmount:
          typeof (order as any).codAmount === 'number'
            ? (order as any).codAmount
            : (order.paymentMethod?.toLowerCase().includes('online') || order.paymentMethod?.toLowerCase().includes('bkash'))
            ? 0
            : order.grandTotal,
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        discountAmount: order.discountAmount || undefined,
        couponCode: order.couponCode || undefined,
        grandTotal: order.grandTotal,
        internalNotes: order.internalNotes || undefined,
        items: order.items.map(item => ({
          id: item.id,
          product: {
            id: item.productId || 'unknown',
            name: item.productName,
            category: item.product?.category || '',
            slug: item.product?.slug || '',
            price: item.price,
            featuredImage: item.productImage,
          },
          selectedColor: {
            name: item.colorName,
            hex: item.colorHex,
          },
          selectedSize: item.selectedSize || undefined,
          selectedSet: item.selectedSet || undefined,
          customNote: item.customNote || undefined,
          quantity: item.quantity,
        })),
      }));
    } catch (error: any) {
      console.warn(`[getOrders] Attempt ${attempt}/${maxRetries} failed:`, error?.message || error);
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, attempt * 400));
      } else {
        console.error("Failed to fetch orders from database after retries:", error);
        return [];
      }
    }
  }
  return [];
}

export async function updateOrderStatus(
  orderId: string,
  status: string
): Promise<UpdateOrderStatusResult> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  if (!VALID_ORDER_STATUSES.includes(status as (typeof VALID_ORDER_STATUSES)[number])) {
    return { success: false, error: `Invalid order status: ${status}` };
  }

  try {
    if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
      return {
        success: true,
        status,
        stockAdjustment: 'none',
        adjustedUnits: 0,
        affectedProductIds: [],
      };
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { orderId },
        include: { items: true },
      });

      if (!order) {
        throw new Error('Order not found');
      }

      const previousStatus = order.status;
      if (previousStatus === status) {
        return {
          previousStatus,
          status,
          stockAdjustment: 'none' as const,
          adjustedUnits: 0,
          affectedProducts: [] as AffectedStockProduct[],
        };
      }

      const updated = await tx.order.updateMany({
        where: { orderId, status: previousStatus },
        data: { status },
      });
      if (updated.count === 0) {
        throw new Error(
          'Order status was updated simultaneously by another request. Please refresh and try again.'
        );
      }

      const wasRestored = isStockRestoredOrderStatus(previousStatus);
      const willBeRestored = isStockRestoredOrderStatus(status);
      const orderItems = order.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      }));

      if (!wasRestored && willBeRestored) {
        const stockRes = await restoreStockInventoryInTx(tx, orderItems);
        return {
          previousStatus,
          status,
          stockAdjustment:
            stockRes.adjustedUnits > 0 ? ('restored' as const) : ('none' as const),
          adjustedUnits: stockRes.adjustedUnits,
          affectedProducts: stockRes.affectedProducts,
        };
      }

      if (wasRestored && !willBeRestored) {
        const stockRes = await deductStockInventoryInTx(tx, orderItems, {
          strictAvailability: true,
        });
        return {
          previousStatus,
          status,
          stockAdjustment:
            stockRes.adjustedUnits > 0 ? ('deducted' as const) : ('none' as const),
          adjustedUnits: stockRes.adjustedUnits,
          affectedProducts: stockRes.affectedProducts,
        };
      }

      return {
        previousStatus,
        status,
        stockAdjustment: 'none' as const,
        adjustedUnits: 0,
        affectedProducts: [] as AffectedStockProduct[],
      };
    });

    revalidateStockAffectedPaths(txResult.affectedProducts);

    return {
      success: true,
      previousStatus: txResult.previousStatus,
      status: txResult.status,
      stockAdjustment: txResult.stockAdjustment,
      adjustedUnits: txResult.adjustedUnits,
      affectedProductIds: txResult.affectedProducts.map((p) => p.id),
    };
  } catch (error: unknown) {
    if (!(error instanceof InsufficientStockError)) {
      console.error('[updateOrderStatus] Error:', error);
    }
    return {
      success: false,
      error: (error as Error)?.message || String(error),
    };
  }
}

export async function updateOrderPaymentStatus(orderId: string, paymentStatus: 'pending' | 'verified' | 'fake') {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    const updated = await prisma.order.update({
      where: { orderId },
      data: { paymentStatus },
    });
    try {
      revalidatePath('/admin');
      revalidatePath('/track-order');
      revalidatePath('/account/orders');
    } catch {}
    return { success: true, order: updated };
  } catch (error) {
    console.error('[updateOrderPaymentStatus] Error:', error);
    return { success: false, error: String(error) };
  }
}

export async function updateOrderCodAmount(orderId: string, codAmount: number) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    const updated = await prisma.order.update({
      where: { orderId },
      data: { codAmount: Math.max(0, codAmount) },
    });
    try {
      revalidatePath('/admin');
      revalidatePath('/track-order');
    } catch {}
    return { success: true, order: updated };
  } catch (error) {
    console.error('[updateOrderCodAmount] Error:', error);
    return { success: false, error: String(error) };
  }
}

export async function updateOrderCourier(orderId: string, courierPartner: string, consignmentId: string) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    await prisma.order.update({
      where: { orderId },
      data: { courierPartner, consignmentId },
    });
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export async function updateInternalNotes(orderId: string, internalNotes: string) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    await prisma.order.update({
      where: { orderId },
      data: { internalNotes },
    });
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export async function deleteOrder(orderId: string) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    await prisma.order.delete({
      where: { orderId },
    });
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export interface UpdateOrderItemProductResult {
  success: boolean;
  error?: string;
  newSubtotal?: number;
  newDiscount?: number | null;
  finalShippingFee?: number;
  finalGrandTotal?: number;
  restoredUnits?: number;
  deductedUnits?: number;
  restoredProductName?: string;
  deductedProductName?: string;
  affectedProductIds?: string[];
}

export async function updateOrderItemQuantity(
  orderId: string,
  itemId: string,
  newQuantity: number,
  customGrandTotal?: number,
  customShippingFee?: number
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (newQuantity < 1) {
      return { success: false, error: 'Quantity must be at least 1' };
    }

    if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
      return { success: true };
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { orderId },
        include: { items: true },
      });

      if (!order) {
        throw new Error('Order not found');
      }

      // Match item by id or fallback to item-index or first item
      let targetItem = order.items.find((i) => i.id === itemId);
      if (!targetItem && typeof itemId === 'string' && itemId.startsWith('item-')) {
        const idx = parseInt(itemId.replace('item-', ''), 10);
        if (!isNaN(idx) && order.items[idx]) {
          targetItem = order.items[idx];
        }
      }
      if (!targetItem) {
        targetItem = order.items[0];
      }
      if (!targetItem) {
        throw new Error('Order item not found');
      }

      const oldQuantity = targetItem.quantity;
      const quantityDiff = newQuantity - oldQuantity;

      // 1. Calculate new subtotal
      const newSubtotal = order.items.reduce((sum, item) => {
        const q = item.id === targetItem.id ? newQuantity : item.quantity;
        return sum + item.price * q;
      }, 0);

      // 2. Calculate proportional discount
      let newDiscount = order.discountAmount;
      if (order.subtotal > 0 && typeof order.discountAmount === 'number' && order.discountAmount > 0) {
        const discountRatio = order.discountAmount / order.subtotal;
        newDiscount = Math.round(newSubtotal * discountRatio);
      }

      // 3. Determine shipping fee
      let finalShippingFee = order.shippingFee;
      if (typeof customShippingFee === 'number' && !isNaN(customShippingFee) && customShippingFee >= 0) {
        finalShippingFee = customShippingFee;
      }

      // 4. Calculate new grand total & COD amount
      const calculatedGrandTotal = Math.max(
        0,
        Math.round(newSubtotal - (newDiscount || 0) + finalShippingFee)
      );

      const finalGrandTotal =
        typeof customGrandTotal === 'number' && !isNaN(customGrandTotal) && customGrandTotal >= 0
          ? customGrandTotal
          : calculatedGrandTotal;

      const isOnlinePayment =
        order.paymentMethod?.toLowerCase().includes('online') ||
        order.paymentMethod?.toLowerCase().includes('bkash');
      const finalCodAmount = isOnlinePayment ? 0 : finalGrandTotal;

      // 5. Update item & order with optimistic concurrency guards
      const updatedItem = await tx.orderItem.updateMany({
        where: { id: targetItem.id, quantity: oldQuantity },
        data: { quantity: newQuantity },
      });
      if (updatedItem.count === 0) {
        throw new Error(
          'Order item was updated simultaneously by another request. Please refresh and try again.'
        );
      }

      const updatedOrder = await tx.order.updateMany({
        where: { orderId, status: order.status },
        data: {
          subtotal: newSubtotal,
          discountAmount: newDiscount,
          shippingFee: finalShippingFee,
          grandTotal: finalGrandTotal,
          codAmount: finalCodAmount,
        },
      });
      if (updatedOrder.count === 0) {
        throw new Error(
          'Order status changed simultaneously. Please refresh and try again.'
        );
      }

      // 6. Adjust product stock if tracked and order is currently active (not cancelled/returned)
      const affectedProducts: AffectedStockProduct[] = [];
      const shouldAdjustStock = !isStockRestoredOrderStatus(order.status);
      if (shouldAdjustStock && targetItem.productId && quantityDiff !== 0) {
        if (quantityDiff < 0) {
          const stockRes = await restoreStockInventoryInTx(tx, [
            { productId: targetItem.productId, quantity: Math.abs(quantityDiff) },
          ]);
          affectedProducts.push(...stockRes.affectedProducts);
        } else if (quantityDiff > 0) {
          const stockRes = await deductStockInventoryInTx(
            tx,
            [{ productId: targetItem.productId, quantity: quantityDiff }],
            { strictAvailability: true, actionLabel: 'increase item quantity' }
          );
          affectedProducts.push(...stockRes.affectedProducts);
        }
      }

      return {
        newSubtotal,
        newDiscount,
        finalShippingFee,
        finalGrandTotal,
        affectedProducts,
      };
    });

    revalidateStockAffectedPaths(txResult.affectedProducts);

    return {
      success: true,
      newSubtotal: txResult.newSubtotal,
      newDiscount: txResult.newDiscount,
      finalShippingFee: txResult.finalShippingFee,
      finalGrandTotal: txResult.finalGrandTotal,
    };
  } catch (error: unknown) {
    if (!(error instanceof InsufficientStockError)) {
      console.error('[updateOrderItemQuantity] Error:', error);
    }
    return { success: false, error: (error as Error)?.message || 'Failed to update item quantity' };
  }
}

export async function updateOrderItemProduct({
  orderId,
  itemId,
  newProduct,
  newColor,
  newSize,
  newQuantity,
  customUnitPrice,
  customGrandTotal,
  customShippingFee,
  customNote,
  newSet,
}: {
  orderId: string;
  itemId: string;
  newProduct: {
    id: string;
    name: string;
    category?: string;
    slug?: string;
    price: number;
    featuredImage: string;
  };
  newColor: {
    name: string;
    hex: string;
  };
  newSize?: string;
  newQuantity: number;
  customUnitPrice?: number;
  customGrandTotal?: number;
  customShippingFee?: number;
  customNote?: string;
  newSet?: string;
}): Promise<UpdateOrderItemProductResult> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (newQuantity < 1) {
      return { success: false, error: 'Quantity must be at least 1' };
    }

    if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
      return { success: true };
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { orderId },
        include: { items: true },
      });

      if (!order) {
        throw new Error('Order not found');
      }

      // Match item by id or fallback to item-index or first item
      let targetItem = order.items.find((i) => i.id === itemId);
      if (!targetItem && typeof itemId === 'string' && itemId.startsWith('item-')) {
        const idx = parseInt(itemId.replace('item-', ''), 10);
        if (!isNaN(idx) && order.items[idx]) {
          targetItem = order.items[idx];
        }
      }
      if (!targetItem) {
        targetItem = order.items[0];
      }
      if (!targetItem) {
        throw new Error('Order item not found');
      }

      const oldQuantity = targetItem.quantity;
      const oldProductId = targetItem.productId;

      const unitPrice =
        typeof customUnitPrice === 'number' && !isNaN(customUnitPrice) && customUnitPrice >= 0
          ? customUnitPrice
          : newProduct.price;

      // 1. Calculate new subtotal
      const newSubtotal = order.items.reduce((sum, item) => {
        if (item.id === targetItem.id) {
          return sum + unitPrice * newQuantity;
        }
        return sum + item.price * item.quantity;
      }, 0);

      // 2. Calculate proportional discount if voucher was used
      let newDiscount = order.discountAmount;
      if (order.subtotal > 0 && typeof order.discountAmount === 'number' && order.discountAmount > 0) {
        const discountRatio = order.discountAmount / order.subtotal;
        newDiscount = Math.round(newSubtotal * discountRatio);
      }

      // 3. Determine shipping fee
      let finalShippingFee = order.shippingFee;
      if (typeof customShippingFee === 'number' && !isNaN(customShippingFee) && customShippingFee >= 0) {
        finalShippingFee = customShippingFee;
      }

      // 4. Calculate new grand total & COD amount
      const calculatedGrandTotal = Math.max(
        0,
        Math.round(newSubtotal - (newDiscount || 0) + finalShippingFee)
      );

      const finalGrandTotal =
        typeof customGrandTotal === 'number' && !isNaN(customGrandTotal) && customGrandTotal >= 0
          ? customGrandTotal
          : calculatedGrandTotal;

      const isOnlinePayment =
        order.paymentMethod?.toLowerCase().includes('online') ||
        order.paymentMethod?.toLowerCase().includes('bkash');
      const finalCodAmount = isOnlinePayment ? 0 : finalGrandTotal;

      // 5. Resolve validProductId inside transaction (id first, then slug fallback)
      let validProductId: string | null = null;
      const reqId = typeof newProduct.id === 'string' ? newProduct.id.trim() : '';
      if (reqId && reqId !== 'unknown') {
        const foundById = await tx.product.findUnique({
          where: { id: reqId },
          select: { id: true },
        });
        if (foundById) {
          validProductId = foundById.id;
        }
      }
      if (!validProductId && typeof newProduct.slug === 'string' && newProduct.slug.trim()) {
        const foundBySlug = await tx.product.findUnique({
          where: { slug: newProduct.slug.trim().toLowerCase() },
          select: { id: true },
        });
        if (foundBySlug) {
          validProductId = foundBySlug.id;
        }
      }

      // 6. Update item & order with optimistic concurrency guards
      const updatedItem = await tx.orderItem.updateMany({
        where: {
          id: targetItem.id,
          productId: oldProductId,
          quantity: oldQuantity,
        },
        data: {
          productId: validProductId,
          productName: newProduct.name,
          productImage: newProduct.featuredImage,
          price: unitPrice,
          quantity: newQuantity,
          colorName: newColor.name,
          colorHex: newColor.hex,
          selectedSize: newSize || null,
          selectedSet: newSet !== undefined ? (newSet || null) : targetItem.selectedSet,
          customNote: customNote !== undefined ? (customNote || null) : targetItem.customNote,
        },
      });
      if (updatedItem.count === 0) {
        throw new Error(
          'Order item was updated simultaneously by another request. Please refresh and try again.'
        );
      }

      const updatedOrder = await tx.order.updateMany({
        where: { orderId, status: order.status },
        data: {
          subtotal: newSubtotal,
          discountAmount: newDiscount,
          shippingFee: finalShippingFee,
          grandTotal: finalGrandTotal,
          codAmount: finalCodAmount,
        },
      });
      if (updatedOrder.count === 0) {
        throw new Error(
          'Order status changed simultaneously. Please refresh and try again.'
        );
      }

      // 7. Adjust inventory stocks if tracked and order is currently active (not cancelled/returned)
      const affectedProductsMap = new Map<string, AffectedStockProduct>();
      let restoredUnits = 0;
      let deductedUnits = 0;
      let restoredProductName: string | undefined;
      let deductedProductName: string | undefined;

      const shouldAdjustStock = !isStockRestoredOrderStatus(order.status);
      if (shouldAdjustStock) {
        if (oldProductId && validProductId && oldProductId === validProductId) {
          const diff = newQuantity - oldQuantity;
          if (diff < 0) {
            const stockRes = await restoreStockInventoryInTx(tx, [
              { productId: validProductId, quantity: Math.abs(diff) },
            ]);
            restoredUnits = stockRes.adjustedUnits;
            restoredProductName = stockRes.affectedProducts[0]?.name;
            for (const p of stockRes.affectedProducts) affectedProductsMap.set(p.id, p);
          } else if (diff > 0) {
            const stockRes = await deductStockInventoryInTx(
              tx,
              [{ productId: validProductId, quantity: diff }],
              { strictAvailability: true, actionLabel: 'increase item quantity' }
            );
            deductedUnits = stockRes.adjustedUnits;
            deductedProductName = stockRes.affectedProducts[0]?.name;
            for (const p of stockRes.affectedProducts) affectedProductsMap.set(p.id, p);
          }
        } else {
          if (oldProductId) {
            const stockRes = await restoreStockInventoryInTx(tx, [
              { productId: oldProductId, quantity: oldQuantity },
            ]);
            restoredUnits = stockRes.adjustedUnits;
            restoredProductName = stockRes.affectedProducts[0]?.name;
            for (const p of stockRes.affectedProducts) affectedProductsMap.set(p.id, p);
          }
          if (validProductId) {
            const stockRes = await deductStockInventoryInTx(
              tx,
              [{ productId: validProductId, quantity: newQuantity }],
              { strictAvailability: true, actionLabel: 'swap to this product' }
            );
            deductedUnits = stockRes.adjustedUnits;
            deductedProductName = stockRes.affectedProducts[0]?.name;
            for (const p of stockRes.affectedProducts) affectedProductsMap.set(p.id, p);
          }
        }
      }

      const affectedProducts = Array.from(affectedProductsMap.values());
      return {
        newSubtotal,
        newDiscount,
        finalShippingFee,
        finalGrandTotal,
        restoredUnits,
        deductedUnits,
        restoredProductName,
        deductedProductName,
        affectedProducts,
      };
    });

    revalidateStockAffectedPaths(txResult.affectedProducts);

    return {
      success: true,
      newSubtotal: txResult.newSubtotal,
      newDiscount: txResult.newDiscount,
      finalShippingFee: txResult.finalShippingFee,
      finalGrandTotal: txResult.finalGrandTotal,
      restoredUnits: txResult.restoredUnits,
      deductedUnits: txResult.deductedUnits,
      restoredProductName: txResult.restoredProductName,
      deductedProductName: txResult.deductedProductName,
      affectedProductIds: txResult.affectedProducts.map((p) => p.id),
    };
  } catch (error: unknown) {
    if (!(error instanceof InsufficientStockError)) {
      console.error('[updateOrderItemProduct] Error:', error);
    }
    return { success: false, error: (error as Error)?.message || 'Failed to update order product' };
  }
}


export async function updateOrderShippingFee(
  orderId: string,
  shippingFee: number,
  customGrandTotal?: number
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    const order = await prisma.order.findUnique({
      where: { orderId },
    });
    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    const fee = Math.max(0, shippingFee);
    const calculatedGrandTotal = Math.max(
      0,
      Math.round(order.subtotal - (order.discountAmount || 0) + fee)
    );
    const finalGrandTotal =
      typeof customGrandTotal === 'number' && !isNaN(customGrandTotal) && customGrandTotal >= 0
        ? customGrandTotal
        : calculatedGrandTotal;

    const isOnlinePayment =
      order.paymentMethod?.toLowerCase().includes('online') ||
      order.paymentMethod?.toLowerCase().includes('bkash');

    await prisma.order.update({
      where: { orderId },
      data: {
        shippingFee: fee,
        grandTotal: finalGrandTotal,
        codAmount: isOnlinePayment ? 0 : finalGrandTotal,
      },
    });

    try {
      revalidatePath('/admin');
      revalidatePath('/track-order');
    } catch {}

    return { success: true, shippingFee: fee, grandTotal: finalGrandTotal };
  } catch (error: unknown) {
    console.error('[updateOrderShippingFee] Error:', error);
    return { success: false, error: (error as Error)?.message || 'Failed to update delivery fee' };
  }
}

export async function updateOrderTotals(
  orderId: string,
  grandTotal: number,
  discountAmount?: number,
  subtotal?: number,
  shippingFee?: number
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    const existing = await prisma.order.findUnique({
      where: { orderId },
      select: { paymentMethod: true },
    });
    if (!existing) {
      return { success: false, error: 'Order not found' };
    }

    const isOnlinePayment =
      existing.paymentMethod?.toLowerCase().includes('online') ||
      existing.paymentMethod?.toLowerCase().includes('bkash');

    const data: {
      grandTotal: number;
      codAmount?: number;
      discountAmount?: number;
      subtotal?: number;
      shippingFee?: number;
    } = { grandTotal };
    if (!isOnlinePayment) {
      data.codAmount = grandTotal;
    }
    if (typeof discountAmount === 'number') data.discountAmount = discountAmount;
    if (typeof subtotal === 'number') data.subtotal = subtotal;
    if (typeof shippingFee === 'number') data.shippingFee = shippingFee;

    await prisma.order.update({
      where: { orderId },
      data,
    });

    try {
      revalidatePath('/admin');
      revalidatePath('/track-order');
    } catch {}

    return { success: true };
  } catch (error: unknown) {
    console.error('[updateOrderTotals] Error:', error);
    return { success: false, error: (error as Error)?.message || 'Failed to update order totals' };
  }
}

export async function getNextOrderIdAction(): Promise<string> {
  const session = await verifyAdminSession();
  if (!session) {
    throw new Error('Unauthorized');
  }
  return await generateNextOrderId();
}

function maskPublicName(fullName?: string | null): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return 'Valued Patron';
  return trimmed
    .split(/\s+/)
    .map((token) => {
      if (token.length <= 1) return `${token}*`;
      const stars = '*'.repeat(Math.max(2, Math.min(token.length - 1, 5)));
      return `${token[0]}${stars}`;
    })
    .join(' ');
}

function maskPublicPhone(phone?: string | null): string {
  const trimmed = (phone || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 6) return '******';
  const lastThree = digits.slice(-3);
  if (digits.startsWith('880') && digits.length >= 10) {
    return `+880 ${digits.slice(3, 5)}****${lastThree}`;
  }
  return `${digits.slice(0, 3)}****${lastThree}`;
}

function maskPublicAddress(address?: string | null): string {
  return (address || '').trim() ? 'Verified doorstep address (masked for privacy)' : '';
}

function maskPublicTransactionId(trxId?: string | null): string | null {
  const trimmed = (trxId || '').trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return '****';
  if (trimmed.length <= 6) return `${trimmed.slice(0, 2)}***${trimmed.slice(-1)}`;
  return `${trimmed.slice(0, 3)}****${trimmed.slice(-3)}`;
}

const TRACKING_RATE_WINDOW_MS = 60 * 1000;
const MAX_TRACKING_LOOKUPS_PER_MIN = 15;
const trackingRateMap = new Map<string, { count: number; windowStart: number }>();
let lastTrackingRateCleanup = Date.now();

function checkTrackingRateLimit(ipKey: string): boolean {
  const now = Date.now();
  if (now - lastTrackingRateCleanup > 5 * 60 * 1000) {
    lastTrackingRateCleanup = now;
    for (const [key, entry] of trackingRateMap.entries()) {
      if (now - entry.windowStart > TRACKING_RATE_WINDOW_MS) {
        trackingRateMap.delete(key);
      }
    }
  }

  const existing = trackingRateMap.get(ipKey);
  if (!existing || now - existing.windowStart > TRACKING_RATE_WINDOW_MS) {
    trackingRateMap.set(ipKey, { count: 1, windowStart: now });
    return true;
  }

  if (existing.count >= MAX_TRACKING_LOOKUPS_PER_MIN) {
    return false;
  }

  existing.count += 1;
  return true;
}

/**
 * Public, privacy-safe order tracking lookup by Order ID or Customer Phone.
 * Enforces rate limiting and masks all PII (name, phone, address, TrxID, custom notes)
 * unless the caller is authenticated as the verified account owner or an admin.
 */
export async function getPublicOrderTracking(query: string) {
  try {
    const clean = typeof query === 'string' ? query.trim() : '';
    if (!clean || clean.length > 48) {
      return { success: false, error: 'Please enter a valid Order Reference or Phone Number' };
    }

    try {
      const headerList = await headers();
      const clientIp =
        headerList.get('x-real-ip') ||
        headerList.get('x-forwarded-for')?.split(',')[0].trim() ||
        'unknown';
      if (!checkTrackingRateLimit(clientIp)) {
        return {
          success: false,
          error: 'Too many tracking requests. Please wait a minute before searching again.',
        };
      }
    } catch {
      // Non-request invocation fallback
    }

    const cleanDigits = clean.replace(/[^0-9]/g, '');

    const order = await prisma.order.findFirst({
      where: {
        OR: [
          { orderId: clean },
          ...(cleanDigits.length >= 10 && cleanDigits.length <= 14
            ? [{ customer: { phone: { endsWith: cleanDigits.slice(-10) } } }]
            : []),
        ],
      },
      include: {
        customer: true,
        items: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!order) {
      return { success: false, error: 'No order found matching this reference' };
    }

    const [adminSession, customerSession] = await Promise.all([
      verifyAdminSession(),
      getCustomerSessionFromCookie(),
    ]);
    const isVerifiedOwnerOrAdmin =
      Boolean(adminSession) ||
      Boolean(customerSession?.sub && order.customerUserId && customerSession.sub === order.customerUserId);

    const isDhaka = Boolean(order.customer?.district?.toLowerCase().includes('dhaka'));
    const consignment = order.consignmentId || `ST-${order.orderId.replace(/[^0-9]/g, '') || '884920'}`;

    return {
      success: true,
      order: {
        orderId: order.orderId,
        createdAt: order.createdAt.toISOString(),
        status: order.status,
        courierPartner: order.courierPartner || 'Steadfast Courier',
        consignmentId: consignment,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        transactionId: isVerifiedOwnerOrAdmin
          ? order.transactionId
          : maskPublicTransactionId(order.transactionId),
        codAmount: (order.paymentMethod?.toLowerCase().includes('online') || order.paymentMethod?.toLowerCase().includes('bkash'))
          ? 0
          : (typeof (order as any).codAmount === 'number' ? (order as any).codAmount : order.grandTotal),
        customer: {
          fullName: isVerifiedOwnerOrAdmin
            ? (order.customer?.fullName || 'Valued Patron')
            : maskPublicName(order.customer?.fullName),
          phone: isVerifiedOwnerOrAdmin
            ? (order.customer?.phone || '')
            : maskPublicPhone(order.customer?.phone),
          district: order.customer?.district || (isDhaka ? 'Dhaka' : 'Nationwide'),
          address: isVerifiedOwnerOrAdmin
            ? (order.customer?.address || '')
            : maskPublicAddress(order.customer?.address),
        },
        items: order.items.map((i) => ({
          product: {
            id: i.productId || '',
            name: i.productName,
            category: i.product?.category || '',
            slug: i.product?.slug || '',
            price: i.price,
            featuredImage: i.productImage,
          },
          selectedColor: {
            name: i.colorName || 'Standard',
            hex: i.colorHex || '#DDD6CB',
          },
          selectedSize: i.selectedSize || undefined,
          selectedSet: i.selectedSet || undefined,
          customNote: isVerifiedOwnerOrAdmin ? (i.customNote || undefined) : undefined,
          quantity: i.quantity,
        })),
        grandTotal: order.grandTotal,
        shippingFee: order.shippingFee,
        subtotal: order.subtotal,
      },
    };
  } catch (error: unknown) {
    console.error('[getPublicOrderTracking] Error:', error);
    return { success: false, error: 'Unable to retrieve tracking details right now. Please try again shortly.' };
  }
}


