import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';

export const STOCK_RESTORED_ORDER_STATUSES = ['cancelled', 'returned'] as const;

export function isStockRestoredOrderStatus(status?: string | null): boolean {
  return status === 'cancelled' || status === 'returned';
}

export class InsufficientStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientStockError';
  }
}

export interface AffectedStockProduct {
  id: string;
  slug: string;
  category: string;
  name: string;
}

export interface StockAdjustmentResult {
  adjustedUnits: number;
  affectedProducts: AffectedStockProduct[];
}

function aggregateTrackedItems(
  items: { productId?: string | null; quantity: number }[]
): Map<string, number> {
  const qtyByProduct = new Map<string, number>();
  for (const item of items || []) {
    if (!item.productId || item.productId === 'unknown' || item.quantity <= 0) {
      continue;
    }
    const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
    qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + qty);
  }
  return qtyByProduct;
}

/**
 * Restores tracked product stock inside an existing Prisma transaction
 * (e.g., when an order is cancelled, returned to merchant, or item quantity reduced).
 * Products with `stockQty === null` (Unlimited mode) are left untouched.
 */
export async function restoreStockInventoryInTx(
  tx: Prisma.TransactionClient,
  items: { productId?: string | null; quantity: number }[]
): Promise<StockAdjustmentResult> {
  const qtyByProduct = aggregateTrackedItems(items);
  if (qtyByProduct.size === 0) {
    return { adjustedUnits: 0, affectedProducts: [] };
  }

  const products = await tx.product.findMany({
    where: { id: { in: Array.from(qtyByProduct.keys()) } },
    select: {
      id: true,
      slug: true,
      category: true,
      name: true,
      stockQty: true,
      inStock: true,
      colorways: {
        select: { id: true, inStock: true },
      },
    },
  });

  let adjustedUnits = 0;
  const affectedProducts: AffectedStockProduct[] = [];

  for (const product of products) {
    if (product.stockQty === null) {
      continue;
    }
    const delta = qtyByProduct.get(product.id) || 0;
    if (delta <= 0) {
      continue;
    }

    await tx.product.update({
      where: { id: product.id },
      data: {
        stockQty: { increment: delta },
        inStock: true,
      },
    });

    const allColorwaysOut =
      product.colorways.length > 0 && product.colorways.every((c) => !c.inStock);
    if (product.colorways.length === 1 || allColorwaysOut) {
      await tx.productColorway.updateMany({
        where: { productId: product.id },
        data: { inStock: true },
      });
    }

    adjustedUnits += delta;
    affectedProducts.push({
      id: product.id,
      slug: product.slug,
      category: product.category,
      name: product.name,
    });
  }

  return { adjustedUnits, affectedProducts };
}

/**
 * Deducts tracked product stock inside an existing Prisma transaction.
 * When `strictAvailability` is true (e.g., reactivating a cancelled/returned order),
 * verifies sufficient stock exists and throws `InsufficientStockError` if unavailable.
 */
export async function deductStockInventoryInTx(
  tx: Prisma.TransactionClient,
  items: { productId?: string | null; quantity: number }[],
  options?: { strictAvailability?: boolean; actionLabel?: string }
): Promise<StockAdjustmentResult> {
  const qtyByProduct = aggregateTrackedItems(items);
  if (qtyByProduct.size === 0) {
    return { adjustedUnits: 0, affectedProducts: [] };
  }

  const products = await tx.product.findMany({
    where: { id: { in: Array.from(qtyByProduct.keys()) } },
    select: {
      id: true,
      slug: true,
      category: true,
      name: true,
      stockQty: true,
      inStock: true,
    },
  });

  const strict = Boolean(options?.strictAvailability);
  const actionLabel = options?.actionLabel || 'reactivate order';

  if (strict) {
    for (const product of products) {
      const requiredQty = qtyByProduct.get(product.id) || 0;
      if (requiredQty <= 0) continue;
      if (
        product.inStock === false ||
        (product.stockQty !== null && product.stockQty < requiredQty)
      ) {
        throw new InsufficientStockError(
          `Cannot ${actionLabel}: "${product.name}" has ${Math.max(0, product.stockQty ?? 0)} pcs in stock (requires ${requiredQty}).`
        );
      }
    }
  }

  let adjustedUnits = 0;
  const affectedProducts: AffectedStockProduct[] = [];

  for (const product of products) {
    if (product.stockQty === null) {
      continue;
    }
    const delta = qtyByProduct.get(product.id) || 0;
    if (delta <= 0) {
      continue;
    }

    if (strict) {
      const updated = await tx.product.updateMany({
        where: { id: product.id, stockQty: { not: null, gte: delta } },
        data: { stockQty: { decrement: delta } },
      });
      if (updated.count === 0) {
        throw new InsufficientStockError(
          `Cannot ${actionLabel}: "${product.name}" does not have enough stock (${delta} required).`
        );
      }
      await tx.product.updateMany({
        where: { id: product.id, stockQty: { lte: 0 }, NOT: { stockQty: null } },
        data: { inStock: false, stockQty: 0 },
      });
      adjustedUnits += delta;
      affectedProducts.push({
        id: product.id,
        slug: product.slug,
        category: product.category,
        name: product.name,
      });
    } else if (product.stockQty > 0) {
      await tx.product.updateMany({
        where: { id: product.id, stockQty: { not: null, gt: 0 } },
        data: { stockQty: { decrement: delta } },
      });
      await tx.product.updateMany({
        where: { id: product.id, stockQty: { lte: 0 }, NOT: { stockQty: null } },
        data: { inStock: false, stockQty: 0 },
      });
      adjustedUnits += delta;
      affectedProducts.push({
        id: product.id,
        slug: product.slug,
        category: product.category,
        name: product.name,
      });
    }
  }

  return { adjustedUnits, affectedProducts };
}

/**
 * Internal server-only helper (intentionally NOT a 'use server' action)
 * to atomically deduct inventory stock when an order is created or converted.
 */
export async function deductStockInventory(
  items: { productId: string | null; quantity: number }[]
): Promise<{ success: boolean; error?: string; affectedProducts?: AffectedStockProduct[] }> {
  try {
    if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) return { success: true, affectedProducts: [] };
    const result = await prisma.$transaction((tx) =>
      deductStockInventoryInTx(tx, items, { strictAvailability: false })
    );

    return { success: true, affectedProducts: result.affectedProducts };
  } catch (error: unknown) {
    console.error('[deductStockInventory] Error:', error);
    return {
      success: false,
      error: (error as Error)?.message || 'Failed to deduct stock',
    };
  }
}
