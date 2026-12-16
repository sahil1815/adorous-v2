/**
 * Single source of truth for canonical product pricing and availability.
 * Used across storefront cards, product pages, metadata, JSON-LD, /pricing,
 * /llms-full.txt, /api/mcp, and Google/Meta product feeds.
 */

export interface CanonicalPricing {
  sellingPrice: number;
  comparePrice: number | null;
  discountPercent: number;
}

export function resolveCanonicalProductPricing(product: {
  price: number | string;
  originalPrice?: number | string | null;
}): CanonicalPricing {
  const sellingPrice = Math.max(0, Math.round(Number(product.price) || 0));
  const rawOriginal =
    product.originalPrice !== null && product.originalPrice !== undefined
      ? Math.max(0, Math.round(Number(product.originalPrice) || 0))
      : 0;

  const comparePrice = rawOriginal > sellingPrice ? rawOriginal : null;
  const discountPercent =
    comparePrice && comparePrice > sellingPrice
      ? Math.round(((comparePrice - sellingPrice) / comparePrice) * 100)
      : 0;

  return {
    sellingPrice,
    comparePrice,
    discountPercent,
  };
}

export function isProductAvailable(product: {
  inStock?: boolean | null;
  stockQty?: number | null;
}): boolean {
  const flag = product.inStock ?? true;
  if (!flag) return false;
  if (product.stockQty !== null && product.stockQty !== undefined) {
    return Number(product.stockQty) > 0;
  }
  return true;
}
