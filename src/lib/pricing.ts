/**
 * Pricing calculation utility for Adorous Fashion.
 * Supports:
 * - Base price (Compare price)
 * - Discount (Percent % or Flat ৳)
 * - Non-destructive pause/resume toggle (`discountEnabled`)
 * - Computes effective selling price strictly in integer format (no decimals)
 */

export type DiscountRuleOperator = 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'all';

export function calculateSellingPrice(
  basePrice: number | string,
  discount?: number | string | null,
  discountType?: 'percent' | 'flat' | null | string,
  discountEnabled: boolean = true
): {
  sellingPrice: number;
  comparePrice: number;
  discountPercent: number;
  discountAmount: number;
  savedDiscountPercent: number;
  savedDiscountAmount: number;
  isPaused: boolean;
} {
  const base = Math.max(0, Math.round(Number(basePrice) || 0));
  const disc = Number(discount) || 0;
  const type = discountType === 'flat' ? 'flat' : 'percent';

  if (disc <= 0 || base <= 0) {
    return {
      sellingPrice: base,
      comparePrice: base,
      discountPercent: 0,
      discountAmount: 0,
      savedDiscountPercent: 0,
      savedDiscountAmount: 0,
      isPaused: false,
    };
  }

  let activeSellingPrice = base;
  let savedDiscountAmount = 0;

  if (type === 'percent') {
    const pct = Math.min(100, Math.max(0, Math.round(disc)));
    savedDiscountAmount = Math.round(base * (pct / 100));
    activeSellingPrice = Math.max(0, base - savedDiscountAmount);
  } else {
    // Flat amount in BDT
    savedDiscountAmount = Math.min(base, Math.max(0, Math.round(disc)));
    activeSellingPrice = Math.max(0, base - savedDiscountAmount);
  }

  const savedDiscountPercent =
    base > 0 ? Math.round(((base - activeSellingPrice) / base) * 100) : 0;

  if (!discountEnabled) {
    return {
      sellingPrice: base,
      comparePrice: base,
      discountPercent: 0,
      discountAmount: 0,
      savedDiscountPercent,
      savedDiscountAmount,
      isPaused: savedDiscountAmount > 0,
    };
  }

  return {
    sellingPrice: activeSellingPrice,
    comparePrice: base,
    discountPercent: savedDiscountPercent,
    discountAmount: savedDiscountAmount,
    savedDiscountPercent,
    savedDiscountAmount,
    isPaused: false,
  };
}

export function resolveProductBasePrice(product: {
  price: number;
  originalPrice?: number | null;
}): number {
  const sell = Math.max(0, Math.round(Number(product.price) || 0));
  const orig =
    product.originalPrice !== null && product.originalPrice !== undefined
      ? Math.round(Number(product.originalPrice))
      : 0;
  return orig > sell ? orig : sell;
}

export function getProductDiscountStats(product: {
  price: number;
  originalPrice?: number | null;
  discount?: number | null;
  discountType?: string | null;
  discountEnabled?: boolean | null;
}): {
  basePrice: number;
  discountEnabled: boolean;
  hasConfiguredDiscount: boolean;
  effectiveDiscountPercent: number;
  activeDiscountPercent: number;
  resolvedDiscountValue: number | null;
  resolvedDiscountType: 'percent' | 'flat';
} {
  const basePrice = resolveProductBasePrice(product);
  const discountEnabled = product.discountEnabled !== false;
  const numericDiscount =
    product.discount !== null && product.discount !== undefined
      ? Math.round(Number(product.discount))
      : 0;
  const hasOriginalDiscount =
    product.originalPrice !== null &&
    product.originalPrice !== undefined &&
    Math.round(Number(product.originalPrice)) > Math.round(Number(product.price));

  if (numericDiscount > 0) {
    const resolvedDiscountType = product.discountType === 'flat' ? 'flat' : 'percent';
    const calc = calculateSellingPrice(basePrice, numericDiscount, resolvedDiscountType, true);
    return {
      basePrice,
      discountEnabled,
      hasConfiguredDiscount: calc.savedDiscountAmount > 0,
      effectiveDiscountPercent: calc.savedDiscountPercent,
      activeDiscountPercent: discountEnabled ? calc.savedDiscountPercent : 0,
      resolvedDiscountValue: numericDiscount,
      resolvedDiscountType,
    };
  }

  if (hasOriginalDiscount && basePrice > 0) {
    const sell = Math.max(0, Math.round(Number(product.price) || 0));
    const pct = Math.round(((basePrice - sell) / basePrice) * 100);
    return {
      basePrice,
      discountEnabled,
      hasConfiguredDiscount: pct > 0,
      effectiveDiscountPercent: pct,
      activeDiscountPercent: discountEnabled ? pct : 0,
      resolvedDiscountValue: pct > 0 ? pct : null,
      resolvedDiscountType: 'percent',
    };
  }

  return {
    basePrice,
    discountEnabled,
    hasConfiguredDiscount: false,
    effectiveDiscountPercent: 0,
    activeDiscountPercent: 0,
    resolvedDiscountValue: null,
    resolvedDiscountType: 'percent',
  };
}

export function matchesDiscountRule(
  effectiveDiscountPercent: number,
  hasDiscount: boolean,
  operator: DiscountRuleOperator,
  thresholdPercent: number
): boolean {
  if (!hasDiscount || effectiveDiscountPercent <= 0) return false;
  switch (operator) {
    case 'lt':
      return effectiveDiscountPercent < thresholdPercent;
    case 'lte':
      return effectiveDiscountPercent <= thresholdPercent;
    case 'gt':
      return effectiveDiscountPercent > thresholdPercent;
    case 'gte':
      return effectiveDiscountPercent >= thresholdPercent;
    case 'eq':
      return effectiveDiscountPercent === thresholdPercent;
    case 'all':
      return true;
    default:
      return false;
  }
}
