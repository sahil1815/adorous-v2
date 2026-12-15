import type { Product } from '@/types';

export const LOW_STOCK_THRESHOLD = 2;

export type StockBucket = 'in_stock' | 'low_stock' | 'sold_out';

export type StockFilterOption =
  | 'all'
  | 'in_stock'
  | 'stock_alert'
  | 'low_stock'
  | 'sold_out';

export type VisibilityFilterOption = 'all' | 'visible' | 'hidden';

export type InventorySortOption =
  | 'newest'
  | 'stock_urgent'
  | 'stock_low_to_high'
  | 'stock_high_to_low'
  | 'name_asc';

export interface CommittedStockInfo {
  mode: 'unlimited' | 'tracked';
  qty: number;
  bucket: StockBucket;
}

/**
 * Classifies a product's committed stock into `in_stock`, `low_stock`, or `sold_out`
 * and normalizes its tracked/unlimited state.
 */
export function getCommittedStockInfo(
  prod: Pick<Product, 'stockQty' | 'inStock'>
): CommittedStockInfo {
  if (prod.stockQty !== null && prod.stockQty !== undefined) {
    const raw = Number(prod.stockQty);
    const qty = Math.max(0, Math.floor(Number.isFinite(raw) ? raw : 0));

    if (prod.inStock === false || qty === 0) {
      return { mode: 'tracked', qty: 0, bucket: 'sold_out' };
    }
    if (qty <= LOW_STOCK_THRESHOLD) {
      return { mode: 'tracked', qty, bucket: 'low_stock' };
    }
    return { mode: 'tracked', qty, bucket: 'in_stock' };
  }

  if (prod.inStock === false) {
    return { mode: 'tracked', qty: 0, bucket: 'sold_out' };
  }

  return { mode: 'unlimited', qty: 10, bucket: 'in_stock' };
}

/**
 * Returns true if the given stock bucket satisfies the active stock filter.
 */
export function matchesStockFilter(
  bucket: StockBucket,
  filter: StockFilterOption
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'in_stock':
      return bucket === 'in_stock';
    case 'stock_alert':
      return bucket === 'low_stock' || bucket === 'sold_out';
    case 'low_stock':
      return bucket === 'low_stock';
    case 'sold_out':
      return bucket === 'sold_out';
  }
}

function compareNewest(a: Product, b: Product): number {
  const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  const safeTimeA = Number.isFinite(timeA) ? timeA : 0;
  const safeTimeB = Number.isFinite(timeB) ? timeB : 0;
  if (safeTimeB !== safeTimeA) {
    return safeTimeB - safeTimeA;
  }
  return (b.id || '').localeCompare(a.id || '');
}

const URGENCY_RANK: Record<StockBucket, number> = {
  sold_out: 0,
  low_stock: 1,
  in_stock: 2,
};

function getSortableNumericQty(info: CommittedStockInfo): number {
  return info.mode === 'unlimited' ? Number.POSITIVE_INFINITY : info.qty;
}

/**
 * Deterministic product comparator supporting added-date, stock urgency,
 * stock quantity (ascending/descending), and alphabetical sorting.
 */
export function compareInventoryProducts(
  a: Product,
  b: Product,
  sortBy: InventorySortOption,
  getStockTarget?: (p: Product) => Pick<Product, 'stockQty' | 'inStock'>
): number {
  if (sortBy === 'newest') {
    return compareNewest(a, b);
  }

  const infoA = getCommittedStockInfo(getStockTarget ? getStockTarget(a) : a);
  const infoB = getCommittedStockInfo(getStockTarget ? getStockTarget(b) : b);

  if (sortBy === 'stock_urgent') {
    const rankDiff = URGENCY_RANK[infoA.bucket] - URGENCY_RANK[infoB.bucket];
    if (rankDiff !== 0) return rankDiff;

    if (infoA.bucket === 'low_stock') {
      const qtyDiff = infoA.qty - infoB.qty;
      if (qtyDiff !== 0) return qtyDiff;
    }

    return compareNewest(a, b);
  }

  if (sortBy === 'stock_low_to_high') {
    const numA = getSortableNumericQty(infoA);
    const numB = getSortableNumericQty(infoB);
    if (numA !== numB) return numA - numB;
    return compareNewest(a, b);
  }

  if (sortBy === 'stock_high_to_low') {
    const numA = getSortableNumericQty(infoA);
    const numB = getSortableNumericQty(infoB);
    if (numA !== numB) {
      if (numA === Number.POSITIVE_INFINITY) return -1;
      if (numB === Number.POSITIVE_INFINITY) return 1;
      return numB - numA;
    }
    return compareNewest(a, b);
  }

  if (sortBy === 'name_asc') {
    const nameDiff = (a.name || '').localeCompare(b.name || '', undefined, {
      sensitivity: 'base',
    });
    if (nameDiff !== 0) return nameDiff;
    return compareNewest(a, b);
  }

  return compareNewest(a, b);
}

const VALID_STOCK_FILTERS: ReadonlySet<StockFilterOption> = new Set([
  'all',
  'in_stock',
  'stock_alert',
  'low_stock',
  'sold_out',
]);

const VALID_VISIBILITY_FILTERS: ReadonlySet<VisibilityFilterOption> = new Set([
  'all',
  'visible',
  'hidden',
]);

const VALID_SORT_OPTIONS: ReadonlySet<InventorySortOption> = new Set([
  'newest',
  'stock_urgent',
  'stock_low_to_high',
  'stock_high_to_low',
  'name_asc',
]);

export function parseStockFilterParam(value: string | null): StockFilterOption {
  if (value && VALID_STOCK_FILTERS.has(value as StockFilterOption)) {
    return value as StockFilterOption;
  }
  return 'all';
}

export function parseVisibilityFilterParam(
  value: string | null
): VisibilityFilterOption {
  if (value && VALID_VISIBILITY_FILTERS.has(value as VisibilityFilterOption)) {
    return value as VisibilityFilterOption;
  }
  return 'all';
}

export function parseInventorySortParam(
  value: string | null
): InventorySortOption {
  if (value && VALID_SORT_OPTIONS.has(value as InventorySortOption)) {
    return value as InventorySortOption;
  }
  return 'newest';
}
