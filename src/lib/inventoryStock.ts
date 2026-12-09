import { prisma } from '@/lib/db';

/**
 * Internal server-only helper (intentionally NOT a 'use server' action)
 * to atomically deduct inventory stock when an order is created or converted.
 */
export async function deductStockInventory(
  items: { productId: string | null; quantity: number }[]
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!process.env.DATABASE_URL) return { success: true };
    const trackedItems = items.filter((i) => i.productId && i.quantity > 0);
    if (trackedItems.length === 0) return { success: true };

    await prisma.$transaction(
      trackedItems.map((item) =>
        prisma.product.updateMany({
          where: { id: item.productId!, stockQty: { not: null, gt: 0 } },
          data: { stockQty: { decrement: Math.max(1, Math.round(item.quantity)) } },
        })
      )
    );

    // Mark any tracked products that hit 0 as sold out
    await prisma.product.updateMany({
      where: { stockQty: { lte: 0 }, NOT: { stockQty: null } },
      data: { inStock: false, stockQty: 0 },
    });

    return { success: true };
  } catch (error: unknown) {
    console.error('[deductStockInventory] Error:', error);
    return {
      success: false,
      error: (error as Error)?.message || 'Failed to deduct stock',
    };
  }
}
