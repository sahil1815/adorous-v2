import { formatPrice } from '@/lib/formatPrice';
import { resolveCanonicalProductPricing } from '@/lib/productPricing';
import { STORE_CONFIG } from '@/lib/storeConfig';

export interface WhatsAppPricingItemInput {
  price: number;
  originalPrice?: number | null;
  quantity: number;
}

export interface WhatsAppPricingSummaryInput {
  items: WhatsAppPricingItemInput[];
  isNvoOfferActive?: boolean;
  nvoDiscountAmount?: number;
  nvoPayableSubtotal?: number;
  nvoFreeDeliveryActive?: boolean;
  offerLabel?: string;
}

export interface WhatsAppPricingSummary {
  regularSubtotal: number;
  sellingSubtotal: number;
  payableSubtotal: number;
  discountAmount: number;
  discountPercent: number;
  nvoAppliedExtraDiscount: boolean;
  deliveryLine: string;
  pricingLines: string[];
}

export function resolveWhatsAppPricingSummary({
  items,
  isNvoOfferActive = false,
  nvoDiscountAmount = 0,
  nvoPayableSubtotal,
  nvoFreeDeliveryActive = false,
  offerLabel,
}: WhatsAppPricingSummaryInput): WhatsAppPricingSummary {
  let rawRegularSubtotal = 0;
  let rawSellingSubtotal = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const { sellingPrice, comparePrice } = resolveCanonicalProductPricing(item);
    const regularUnit = comparePrice ?? sellingPrice;
    rawRegularSubtotal += regularUnit * qty;
    rawSellingSubtotal += sellingPrice * qty;
  }

  const regularSubtotal = Math.round(rawRegularSubtotal);
  const sellingSubtotal = Math.round(rawSellingSubtotal);

  const hasNvoDiscount = Boolean(
    isNvoOfferActive &&
      nvoDiscountAmount &&
      nvoDiscountAmount > 0 &&
      typeof nvoPayableSubtotal === 'number'
  );
  const payableSubtotal = hasNvoDiscount
    ? Math.max(0, Math.round(nvoPayableSubtotal as number))
    : sellingSubtotal;

  const discountAmount = Math.max(0, regularSubtotal - payableSubtotal);
  const discountPercent =
    regularSubtotal > 0 && discountAmount > 0
      ? Math.round((discountAmount / regularSubtotal) * 100)
      : 0;
  const nvoAppliedExtraDiscount = Boolean(
    hasNvoDiscount && payableSubtotal < sellingSubtotal
  );
  const cleanOfferLabel = offerLabel?.trim() || 'Special Offer';

  let deliveryLine: string;
  if (nvoFreeDeliveryActive) {
    deliveryLine = `Delivery Charge: Free (${cleanOfferLabel})`;
  } else if (sellingSubtotal >= STORE_CONFIG.delivery.freeDeliveryThreshold) {
    deliveryLine = `Delivery Charge: Free (Orders ৳${formatPrice(STORE_CONFIG.delivery.freeDeliveryThreshold)}+)`;
  } else {
    deliveryLine = `Delivery Charge: Dhaka ৳${formatPrice(STORE_CONFIG.delivery.dhakaFee)} / Outside Dhaka ৳${formatPrice(STORE_CONFIG.delivery.outsideDhakaFee)} (will be added)`;
  }

  let pricingLines: string[];
  if (discountAmount > 0) {
    const savingsNote =
      discountPercent > 0
        ? `${discountPercent}% OFF${nvoAppliedExtraDiscount ? ` · ${cleanOfferLabel}` : ''}, Save ৳${formatPrice(discountAmount)}`
        : `Save ৳${formatPrice(discountAmount)}`;
    pricingLines = [
      `Regular Price: ৳${formatPrice(regularSubtotal)}`,
      `Discount Price: ৳${formatPrice(payableSubtotal)} (${savingsNote})`,
      deliveryLine,
    ];
  } else {
    pricingLines = [
      `Product Subtotal: ৳${formatPrice(payableSubtotal)}`,
      deliveryLine,
    ];
  }

  return {
    regularSubtotal,
    sellingSubtotal,
    payableSubtotal,
    discountAmount,
    discountPercent,
    nvoAppliedExtraDiscount,
    deliveryLine,
    pricingLines,
  };
}

export interface DirectProductWhatsAppParams {
  productName: string;
  categoryLabel: string;
  price: number;
  originalPrice?: number | null;
  selectedSetName?: string;
  purchaseMode: 'single' | 'mix';
  selectedColorName: string;
  mixColorItems?: Array<{ name: string; quantity: number }>;
  quantity: number;
  selectedSize?: string;
  customNote?: string;
  isNvoOfferActive?: boolean;
  nvoDiscountAmount?: number;
  nvoPayableSubtotal?: number;
  nvoFreeDeliveryActive?: boolean;
  offerLabel?: string;
}

export function buildDirectProductWhatsAppMessage({
  productName,
  categoryLabel,
  price,
  originalPrice,
  selectedSetName,
  purchaseMode,
  selectedColorName,
  mixColorItems,
  quantity,
  selectedSize,
  customNote,
  isNvoOfferActive,
  nvoDiscountAmount,
  nvoPayableSubtotal,
  nvoFreeDeliveryActive,
  offerLabel,
}: DirectProductWhatsAppParams): string {
  const effectiveQty = Math.max(1, Math.round(Number(quantity) || 1));
  const summary = resolveWhatsAppPricingSummary({
    items: [{ price, originalPrice, quantity: effectiveQty }],
    isNvoOfferActive,
    nvoDiscountAmount,
    nvoPayableSubtotal,
    nvoFreeDeliveryActive,
    offerLabel,
  });

  const { sellingPrice, comparePrice } = resolveCanonicalProductPricing({
    price,
    originalPrice,
  });
  const unitRegular = comparePrice ?? sellingPrice;
  const unitPayable =
    effectiveQty > 0
      ? Math.round(summary.payableSubtotal / effectiveQty)
      : sellingPrice;

  let message = `Hello Adorous Fashion,\n\nI would like to place an order for:\n`;
  message += `Product: ${productName}\n`;
  message += `Category: ${categoryLabel}\n`;

  if (selectedSetName) {
    if (unitRegular > unitPayable) {
      message += `Set / Pack: ${selectedSetName} (৳${formatPrice(unitPayable)}, Regular ৳${formatPrice(unitRegular)})\n`;
    } else {
      message += `Set / Pack: ${selectedSetName} (৳${formatPrice(unitPayable)})\n`;
    }
  }

  if (purchaseMode === 'mix') {
    if (mixColorItems && mixColorItems.length > 0) {
      message += `Colours & Quantities (Mix Order):\n`;
      mixColorItems.forEach((c) => {
        message += ` - ${c.name}: ${c.quantity} pc(s)\n`;
      });
    } else {
      message += `Selected Colour: ${selectedColorName}\n`;
    }
    if (selectedSize) {
      message += `Size: ${selectedSize}\n`;
    }
    if (customNote) {
      message += `Special Instructions: "${customNote}"\n`;
    }
    message += `Total Pieces: ${effectiveQty}\n`;
  } else {
    message += `Selected Colour: ${selectedColorName}\n`;
    if (selectedSize) {
      message += `Size: ${selectedSize}\n`;
    }
    if (customNote) {
      message += `Special Instructions: "${customNote}"\n`;
    }
    message += `Quantity: ${effectiveQty}\n`;
  }

  message += `${summary.pricingLines.join('\n')}\n\n`;
  message += `Payment: Cash on Delivery (COD)\n`;
  message += `Please confirm my delivery details.`;

  return message;
}

export function buildDirectProductWhatsAppUrl(
  params: DirectProductWhatsAppParams
): string {
  const message = buildDirectProductWhatsAppMessage(params);
  return `${STORE_CONFIG.contact.whatsappUrl}?text=${encodeURIComponent(message)}`;
}

export interface CartWhatsAppItem {
  name: string;
  colorName: string;
  selectedSet?: string;
  selectedSize?: string;
  customNote?: string;
  price: number;
  originalPrice?: number | null;
  quantity: number;
}

export interface CartWhatsAppParams {
  items: CartWhatsAppItem[];
  isNvoOfferActive?: boolean;
  nvoDiscountPercent?: number;
  nvoDiscountAmount?: number;
  nvoPayableSubtotal?: number;
  nvoFreeDeliveryActive?: boolean;
  offerLabel?: string;
}

export function buildCartWhatsAppMessage({
  items,
  isNvoOfferActive = false,
  nvoDiscountPercent = 0,
  nvoDiscountAmount = 0,
  nvoPayableSubtotal,
  nvoFreeDeliveryActive = false,
  offerLabel,
}: CartWhatsAppParams): string {
  const summary = resolveWhatsAppPricingSummary({
    items,
    isNvoOfferActive,
    nvoDiscountAmount,
    nvoPayableSubtotal,
    nvoFreeDeliveryActive,
    offerLabel,
  });

  let text = `Hello Adorous Fashion, I would like to place a Cash on Delivery order for:\n\n`;

  items.forEach((item, index) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const { sellingPrice, comparePrice } = resolveCanonicalProductPricing(item);
    const regularUnit = comparePrice ?? sellingPrice;
    const effectiveUnit =
      isNvoOfferActive && nvoDiscountPercent > 0 && nvoDiscountAmount > 0
        ? Math.min(sellingPrice, Math.round(regularUnit * (1 - nvoDiscountPercent / 100)))
        : sellingPrice;

    text += `${index + 1}. ${item.name}\n   Colour: ${item.colorName}\n`;
    if (item.selectedSet) {
      text += `   Set: ${item.selectedSet}\n`;
    }
    if (item.selectedSize) {
      text += `   Size: ${item.selectedSize}\n`;
    }
    if (item.customNote) {
      text += `   Note: "${item.customNote}"\n`;
    }
    if (regularUnit > effectiveUnit) {
      text += `   Qty: ${qty} × ৳${formatPrice(effectiveUnit)} (Regular ৳${formatPrice(regularUnit)}) = ৳${formatPrice(effectiveUnit * qty)}\n\n`;
    } else {
      text += `   Qty: ${qty} × ৳${formatPrice(effectiveUnit)} = ৳${formatPrice(effectiveUnit * qty)}\n\n`;
    }
  });

  text += `${summary.pricingLines.join('\n')}\n\n`;
  text += `Payment: Cash on Delivery (COD)\n`;
  text += `Please confirm my order.`;

  return text;
}

export function buildCartWhatsAppUrl(params: CartWhatsAppParams): string {
  const message = buildCartWhatsAppMessage(params);
  return `${STORE_CONFIG.contact.whatsappUrl}?text=${encodeURIComponent(message)}`;
}
