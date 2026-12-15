'use client';

import React, { Suspense, useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Product, ProductCategory } from '@/types';
import { useInventory } from '@/context/InventoryContext';
import {
  getAllProducts,
  deleteProductAction,
  updateStockAction,
  updateProductBadgesAction,
  updateProductPriceAction,
  toggleProductVisibilityAction,
  toggleProductDiscountAction,
  toggleProductCustomNoteAction,
  DiscountUpdateSummary,
  CustomNoteUpdateSummary,
} from '@/app/actions/productActions';
import {
  CheckCircle2,
  Plus,
  Package,
  Loader2,
  AlertCircle,
  Percent,
  PenLine,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { calculateSellingPrice, getProductDiscountStats } from '@/lib/pricing';
import { CATEGORIES } from '@/data/catalogue';
import {
  StockFilterOption,
  VisibilityFilterOption,
  InventorySortOption,
  getCommittedStockInfo,
  matchesStockFilter,
  compareInventoryProducts,
  parseStockFilterParam,
  parseVisibilityFilterParam,
  parseInventorySortParam,
} from '@/lib/stockStatus';
import InventoryMetricsHeader from '@/components/admin/inventory/InventoryMetricsHeader';
import InventoryFiltersBar, {
  DiscountFilterOption,
  CustomNoteFilterOption,
} from '@/components/admin/inventory/InventoryFiltersBar';
import InventoryProductCard from '@/components/admin/inventory/InventoryProductCard';
import ProductDeleteModal from '@/components/admin/inventory/ProductDeleteModal';
import BulkDiscountModal from '@/components/admin/inventory/BulkDiscountModal';
import BulkCustomInstructionsModal from '@/components/admin/inventory/BulkCustomInstructionsModal';

function fromDbProduct(p: any): Product {
  const isProdInStock = (p.inStock ?? true) && (p.stockQty === null || p.stockQty === undefined || p.stockQty > 0);
  const rawColorways = p.colorways || [];
  const singleOrAllFalse = rawColorways.length <= 1 || rawColorways.every((c: any) => !c.inStock);

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category as ProductCategory,
    categoryLabel: p.categoryLabel || 'Luxury Accessories',
    tagline: p.tagline || '',
    price: Number(p.price),
    originalPrice: p.originalPrice ? Number(p.originalPrice) : null,
    discount: p.discount !== null && p.discount !== undefined ? Number(p.discount) : null,
    discountType: p.discountType ?? null,
    discountEnabled: p.discountEnabled !== false,
    stockQty: p.stockQty ?? null,
    inStock: p.inStock ?? true,
    description: p.description || '',
    details: Array.isArray(p.details)
      ? p.details.map((d: any) => (typeof d === 'string' ? d : d.text))
      : [],
    piecesIncluded: Array.isArray(p.piecesIncluded)
      ? p.piecesIncluded.map((pi: any) => (typeof pi === 'string' ? pi : pi.text))
      : [],
    colorways: rawColorways.map((cw: any) => ({
      id: cw.colorId || cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: isProdInStock && singleOrAllFalse ? true : (cw.inStock ?? true),
      image: cw.image || null,
    })),
    sizes: p.sizes,
    allowMultipleColors: p.allowMultipleColors,
    allowMultipleSizes: p.allowMultipleSizes,
    hasCustomNote: Boolean(p.hasCustomNote),
    customNotePrompt: p.customNotePrompt ?? null,
    featuredImage: p.featuredImage,
    galleryImages: Array.isArray(p.galleryImages)
      ? p.galleryImages.map((g: any) => (typeof g === 'string' ? g : g.url))
      : [p.featuredImage],
    isNewDrop: Boolean(p.isNewDrop),
    isGiftPick: Boolean(p.isGiftPick),
    isBestseller: Boolean(p.isBestseller),
    featuredRank: p.featuredRank ?? 999,
    isHidden: Boolean(p.isHidden),
    seoKeywords:
      typeof p.seoKeywords === 'string'
        ? p.seoKeywords.split(',')
        : Array.isArray(p.seoKeywords)
        ? p.seoKeywords
        : [],
    createdAt: p.createdAt
      ? (p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt))
      : undefined,
    updatedAt: p.updatedAt
      ? (p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt))
      : undefined,
  };
}

const STOCK_FILTER_LABELS: Record<Exclude<StockFilterOption, 'all'>, string> = {
  in_stock: 'In Stock',
  stock_alert: 'Stock Alerts (Low + Sold Out)',
  low_stock: 'Low Stock (1–2 left)',
  sold_out: 'Sold Out (0 pcs)',
};

function AdminInventoryContent() {
  const searchParams = useSearchParams();

  const {
    customProducts,
    allProducts: contextProducts,
    deleteProduct,
    updateProductStock,
    updateProductBadges,
    updateProductPrice,
    applyDiscountUpdates,
    updateProductCustomNote,
    applyCustomNoteUpdates,
    updateProductVisibility,
    getEffectiveProduct,
  } = useInventory();

  // Database loaded products
  const [dbProducts, setDbProducts] = useState<Product[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Search, Filter & Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilterOption>(() =>
    parseVisibilityFilterParam(searchParams.get('visibility'))
  );
  const [stockFilter, setStockFilter] = useState<StockFilterOption>(() =>
    parseStockFilterParam(searchParams.get('stock'))
  );
  const [sortBy, setSortBy] = useState<InventorySortOption>(() =>
    parseInventorySortParam(searchParams.get('sort'))
  );
  const [discountFilter, setDiscountFilter] = useState<DiscountFilterOption>('all');
  const [customNoteFilter, setCustomNoteFilter] = useState<CustomNoteFilterOption>('all');
  const [togglingVisibilityId, setTogglingVisibilityId] = useState<string | null>(null);
  const [togglingDiscountId, setTogglingDiscountId] = useState<string | null>(null);
  const [togglingCustomNoteId, setTogglingCustomNoteId] = useState<string | null>(null);
  const [isBulkDiscountOpen, setIsBulkDiscountOpen] = useState(false);
  const [isBulkCustomNoteOpen, setIsBulkCustomNoteOpen] = useState(false);

  // Inline Price Editing
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [basePriceInput, setBasePriceInput] = useState<number | string>(0);
  const [discountInput, setDiscountInput] = useState<number | string>('');
  const [discountTypeInput, setDiscountTypeInput] = useState<'percent' | 'flat'>('percent');
  const [discountEnabledInput, setDiscountEnabledInput] = useState<boolean>(true);
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [savedSuccessId, setSavedSuccessId] = useState<string | null>(null);

  // Stock per product state
  const [stockInputs, setStockInputs] = useState<
    Record<
      string,
      { qty: number; mode: 'unlimited' | 'tracked'; saving: boolean; saved: boolean; error: string | null }
    >
  >({});

  // Deletion Modal
  const [deleteModalProduct, setDeleteModalProduct] = useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Global toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Sync visibility, stock, and sort params to URL without triggering Next.js router navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    if (visibilityFilter === 'all') {
      params.delete('visibility');
    } else {
      params.set('visibility', visibilityFilter);
    }

    if (stockFilter === 'all') {
      params.delete('stock');
    } else {
      params.set('stock', stockFilter);
    }

    if (sortBy === 'newest') {
      params.delete('sort');
    } else {
      params.set('sort', sortBy);
    }

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [visibilityFilter, stockFilter, sortBy]);

  // Fetch real products from PostgreSQL
  useEffect(() => {
    let isMounted = true;
    async function fetchInventory() {
      try {
        setIsLoading(true);
        const serverProducts = await getAllProducts(true, 'newest');
        if (isMounted && serverProducts) {
          setDbProducts(serverProducts.map(fromDbProduct));
        }
      } catch (err) {
        console.warn('[AdminInventory] Falling back to client context:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    fetchInventory();
    return () => {
      isMounted = false;
    };
  }, []);

  // Quick 1-click Visibility Toggle Handler
  const handleToggleVisibility = async (prod: Product, targetHidden: boolean) => {
    setTogglingVisibilityId(prod.id);
    setDbProducts((prev) =>
      prev
        ? prev.map((p) =>
            p.id === prod.id || p.slug === prod.slug ? { ...p, isHidden: targetHidden } : p
          )
        : null
    );
    updateProductVisibility(prod.id, targetHidden);

    const res = await toggleProductVisibilityAction(prod.id, targetHidden);
    setTogglingVisibilityId(null);

    if (res.success) {
      showToast(
        `"${prod.name}" is now ${targetHidden ? 'hidden from storefront' : 'live on storefront'}`
      );
    } else {
      setDbProducts((prev) =>
        prev
          ? prev.map((p) =>
              p.id === prod.id || p.slug === prod.slug ? { ...p, isHidden: !targetHidden } : p
            )
          : null
      );
      updateProductVisibility(prod.id, !targetHidden);
      showToast(res.error || 'Failed to update visibility', 'error');
    }
  };

  // Quick 1-click Custom Instructions Show/Hide Handler
  const handleToggleCustomNote = async (prod: Product, targetEnabled: boolean) => {
    setTogglingCustomNoteId(prod.id);
    setDbProducts((prev) =>
      prev
        ? prev.map((p) =>
            p.id === prod.id || p.slug === prod.slug
              ? { ...p, hasCustomNote: targetEnabled }
              : p
          )
        : null
    );
    updateProductCustomNote(prod.id, targetEnabled);

    const res = await toggleProductCustomNoteAction(prod.id, targetEnabled);
    setTogglingCustomNoteId(null);

    if (res.success) {
      showToast(
        `Custom instructions ${targetEnabled ? 'shown on PDP & Cart' : 'hidden'} for "${prod.name}"`
      );
    } else {
      setDbProducts((prev) =>
        prev
          ? prev.map((p) =>
              p.id === prod.id || p.slug === prod.slug
                ? { ...p, hasCustomNote: !targetEnabled }
                : p
            )
          : null
      );
      updateProductCustomNote(prod.id, !targetEnabled);
      showToast(res.error || 'Failed to update custom instructions setting', 'error');
    }
  };

  // Bulk Custom Instructions Applied Handler
  const handleBulkCustomNotesApplied = (
    updatedCount: number,
    updatedProducts: CustomNoteUpdateSummary[],
    action: 'enable' | 'disable'
  ) => {
    if (updatedProducts.length > 0) {
      applyCustomNoteUpdates(updatedProducts);
      const byId = new Map<string, CustomNoteUpdateSummary>(
        updatedProducts.map((u) => [u.id, u])
      );
      setDbProducts((prev) =>
        prev
          ? prev.map((p) => {
              const match = byId.get(p.id);
              if (!match) return p;
              return {
                ...p,
                hasCustomNote: match.hasCustomNote,
                customNotePrompt: match.customNotePrompt,
              };
            })
          : null
      );
    }

    showToast(
      `Custom instructions ${action === 'enable' ? 'enabled' : 'hidden'} for ${updatedCount} product${updatedCount === 1 ? '' : 's'}.`
    );
  };

  // Derive active product list strictly sorted by added date descending
  const activeProducts: Product[] = useMemo(() => {
    let list: Product[] = [];
    if (dbProducts === null) {
      list = [...contextProducts];
    } else {
      const map = new Map<string, Product>();
      dbProducts.forEach((p) => {
        map.set(p.id, p);
        map.set(p.slug, p);
      });

      const merged = [...dbProducts];
      contextProducts.forEach((cp) => {
        if (!map.has(cp.id) && !map.has(cp.slug)) {
          merged.unshift(cp);
        }
      });
      list = merged;
    }

    return [...list].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeB !== timeA) {
        return timeB - timeA;
      }
      return (b.id || '').localeCompare(a.id || '');
    });
  }, [dbProducts, contextProducts]);

  // Committed stock target (avoids localStorage stale overrides once DB products have loaded)
  const getCommittedStockTarget = (prod: Product) =>
    dbProducts === null ? getEffectiveProduct(prod) : prod;

  // Stock state helper
  const getStockState = (prod: Product) => {
    if (stockInputs[prod.id]) return stockInputs[prod.id];
    const info = getCommittedStockInfo(getCommittedStockTarget(prod));
    return {
      qty: info.qty,
      mode: info.mode,
      saving: false,
      saved: false,
      error: null,
    };
  };

  const handleStockModeChange = (productId: string, mode: 'unlimited' | 'tracked') => {
    const product = activeProducts.find((p) => p.id === productId);
    const current =
      stockInputs[productId] ||
      (product
        ? getStockState(product)
        : { qty: 10, mode: 'unlimited' as const, saving: false, saved: false, error: null });

    const nextQty =
      mode === 'tracked' && current.mode === 'unlimited' && current.qty <= 0
        ? 10
        : Math.max(0, Math.floor(Number.isFinite(Number(current.qty)) ? Number(current.qty) : 0));

    setStockInputs((prev) => ({
      ...prev,
      [productId]: {
        ...current,
        mode,
        qty: nextQty,
        saved: false,
        error: null,
      },
    }));
  };

  const handleStockQtyChange = (productId: string, qty: number) => {
    const product = activeProducts.find((p) => p.id === productId);
    const current =
      stockInputs[productId] ||
      (product
        ? getStockState(product)
        : { qty: 0, mode: 'tracked' as const, saving: false, saved: false, error: null });

    const normalizedQty = Math.max(
      0,
      Math.floor(Number.isFinite(Number(qty)) ? Number(qty) : 0)
    );

    setStockInputs((prev) => ({
      ...prev,
      [productId]: { ...current, qty: normalizedQty, saved: false, error: null },
    }));
  };

  // Save stock directly to PostgreSQL
  const handleSaveStock = async (prod: Product) => {
    const s = stockInputs[prod.id] || getStockState(prod);
    setStockInputs((prev) => ({
      ...prev,
      [prod.id]: { ...s, saving: true, error: null },
    }));

    const qty = s.mode === 'unlimited' ? null : Math.max(0, s.qty);
    const res = await updateStockAction(prod.id, qty);

    if (res.success) {
      const isNowInStock = qty === null || qty > 0;
      setDbProducts((prev) =>
        prev
          ? prev.map((p) =>
              p.id === prod.id || p.slug === prod.slug
                ? {
                    ...p,
                    stockQty: qty,
                    inStock: isNowInStock,
                    colorways: (p.colorways || []).map((cw) => ({
                      ...cw,
                      inStock: isNowInStock
                        ? p.colorways.length <= 1 || p.colorways.every((c) => !c.inStock)
                          ? true
                          : cw.inStock
                        : false,
                    })),
                  }
                : p
            )
          : null
      );

      const newStatus = qty === null || qty > 2 ? 'in_stock' : qty > 0 ? 'low_stock' : 'sold_out';
      updateProductStock(prod.id, newStatus);

      setStockInputs((prev) => ({
        ...prev,
        [prod.id]: { ...s, saving: false, saved: true, error: null },
      }));
      setTimeout(
        () =>
          setStockInputs((prev) => ({
            ...prev,
            [prod.id]: { ...prev[prod.id], saved: false },
          })),
        2000
      );
      showToast(`Stock updated for "${prod.name}"`);
    } else {
      setStockInputs((prev) => ({
        ...prev,
        [prod.id]: {
          ...s,
          saving: false,
          saved: false,
          error: res.error || 'Failed to update stock',
        },
      }));
      showToast(res.error || 'Failed to update stock in database', 'error');
    }
  };

  // Quick 1-click status presets
  const handleQuickPreset = async (
    prod: Product,
    target: 'in_stock' | 'low_stock' | 'sold_out'
  ) => {
    let newQty: number | null = null;
    let mode: 'unlimited' | 'tracked' = 'unlimited';

    if (target === 'in_stock') {
      newQty = null;
      mode = 'unlimited';
    } else if (target === 'low_stock') {
      newQty = 2;
      mode = 'tracked';
    } else if (target === 'sold_out') {
      newQty = 0;
      mode = 'tracked';
    }

    setStockInputs((prev) => ({
      ...prev,
      [prod.id]: {
        qty: newQty === null ? 10 : newQty,
        mode,
        saving: true,
        saved: false,
        error: null,
      },
    }));

    const res = await updateStockAction(prod.id, newQty);
    if (res.success) {
      const isNowInStock = newQty === null || newQty > 0;
      setDbProducts((prev) =>
        prev
          ? prev.map((p) =>
              p.id === prod.id || p.slug === prod.slug
                ? {
                    ...p,
                    stockQty: newQty,
                    inStock: isNowInStock,
                    colorways: (p.colorways || []).map((cw) => ({
                      ...cw,
                      inStock: isNowInStock
                        ? p.colorways.length <= 1 || p.colorways.every((c) => !c.inStock)
                          ? true
                          : cw.inStock
                        : false,
                    })),
                  }
                : p
            )
          : null
      );
      updateProductStock(prod.id, target);
      setStockInputs((prev) => ({
        ...prev,
        [prod.id]: {
          qty: newQty === null ? 10 : newQty,
          mode,
          saving: false,
          saved: true,
          error: null,
        },
      }));
      setTimeout(
        () =>
          setStockInputs((prev) => ({
            ...prev,
            [prod.id]: { ...prev[prod.id], saved: false },
          })),
        2000
      );
      showToast(`Status set to ${target.replace('_', ' ').toUpperCase()} for "${prod.name}"`);
    } else {
      setStockInputs((prev) => ({
        ...prev,
        [prod.id]: {
          qty: newQty === null ? 10 : newQty,
          mode,
          saving: false,
          saved: false,
          error: res.error || 'Failed to update status',
        },
      }));
      showToast(res.error || 'Database update failed', 'error');
    }
  };

  // Badge updates
  const handleToggleBadge = async (
    prod: Product,
    badgeKey: 'isNewDrop' | 'isBestseller'
  ) => {
    const effective = getEffectiveProduct(prod);
    const newValue = !effective[badgeKey];
    const updates = { [badgeKey]: newValue };

    updateProductBadges(prod.id, updates);

    setDbProducts((prev) =>
      prev
        ? prev.map((p) =>
            p.id === prod.id || p.slug === prod.slug ? { ...p, ...updates } : p
          )
        : null
    );

    const res = await updateProductBadgesAction(prod.id, updates);
    if (!res.success) {
      showToast('Could not persist badge to database', 'error');
    }
  };

  // Inline Price Editing
  const handleStartEditPrice = (prod: Product) => {
    const effective = getEffectiveProduct(prod);
    setEditingPriceId(prod.id);
    const effBase =
      effective.originalPrice && effective.originalPrice > effective.price
        ? effective.originalPrice
        : effective.price;
    setBasePriceInput(effBase);
    if (effective.discount !== null && effective.discount !== undefined) {
      setDiscountInput(effective.discount);
      setDiscountTypeInput((effective.discountType as any) === 'flat' ? 'flat' : 'percent');
      setDiscountEnabledInput(effective.discountEnabled !== false);
    } else if (effective.originalPrice && effective.originalPrice > effective.price) {
      const existingPct = Math.round(
        ((effective.originalPrice - effective.price) / effective.originalPrice) * 100
      );
      setDiscountInput(existingPct);
      setDiscountTypeInput('percent');
      setDiscountEnabledInput(true);
    } else {
      setDiscountInput('');
      setDiscountTypeInput('percent');
      setDiscountEnabledInput(effective.discountEnabled !== false);
    }
  };

  const handleSavePrice = async (prod: Product) => {
    setSavingPriceId(prod.id);
    const numBase = Number(basePriceInput);
    const numDiscount =
      discountInput !== '' && !isNaN(Number(discountInput)) ? Number(discountInput) : 0;
    const finalPricing = calculateSellingPrice(
      numBase,
      numDiscount,
      discountTypeInput,
      discountEnabledInput
    );

    const newSellingPrice = finalPricing.sellingPrice;
    const newComparePrice =
      finalPricing.discountAmount > 0 ? finalPricing.comparePrice : null;
    const newDiscount = numDiscount > 0 ? numDiscount : null;
    const newDiscountType = numDiscount > 0 ? discountTypeInput : null;

    updateProductPrice(
      prod.id,
      newSellingPrice,
      newComparePrice,
      newDiscount,
      newDiscountType,
      discountEnabledInput
    );

    setDbProducts((prev) =>
      prev
        ? prev.map((p) =>
            p.id === prod.id || p.slug === prod.slug
              ? {
                  ...p,
                  price: newSellingPrice,
                  originalPrice: newComparePrice,
                  discount: newDiscount,
                  discountType: newDiscountType,
                  discountEnabled: discountEnabledInput,
                }
              : p
          )
        : null
    );

    const res = await updateProductPriceAction(
      prod.id,
      newSellingPrice,
      newComparePrice,
      newDiscount,
      newDiscountType,
      discountEnabledInput
    );
    setSavingPriceId(null);
    setEditingPriceId(null);

    if (res.success) {
      setSavedSuccessId(prod.id);
      setTimeout(() => setSavedSuccessId(null), 1500);
      showToast(
        !discountEnabledInput && newDiscount
          ? `Price saved for "${prod.name}" (discount paused at 0% on store)`
          : `Price updated for "${prod.name}"`
      );
    } else {
      showToast('Could not persist price change to database', 'error');
    }
  };

  // Quick 1-click Discount Pause / Resume Toggle
  const handleQuickToggleDiscount = async (prod: Product, targetEnabled: boolean) => {
    setTogglingDiscountId(prod.id);
    const res = await toggleProductDiscountAction(prod.id, targetEnabled);
    setTogglingDiscountId(null);

    if (res.success && res.product) {
      const updated = res.product;
      applyDiscountUpdates([updated]);
      setDbProducts((prev) =>
        prev
          ? prev.map((p) =>
              p.id === updated.id || p.slug === updated.slug
                ? {
                    ...p,
                    price: updated.price,
                    originalPrice: updated.originalPrice,
                    discount: updated.discount,
                    discountType: (updated.discountType as any) || 'percent',
                    discountEnabled: updated.discountEnabled,
                  }
                : p
            )
          : null
      );
      showToast(
        targetEnabled
          ? `Discount turned ON for "${prod.name}"`
          : `Discount turned OFF (0% on store) for "${prod.name}"`
      );
    } else {
      showToast(res.error || 'Could not toggle product discount', 'error');
    }
  };

  // Bulk Discount Modal Applied Handler
  const handleBulkDiscountsApplied = (
    updatedCount: number,
    updatedProducts: DiscountUpdateSummary[],
    action: 'pause' | 'resume' | 'clear'
  ) => {
    if (updatedProducts.length > 0) {
      applyDiscountUpdates(updatedProducts);
      const byId = new Map<string, DiscountUpdateSummary>(
        updatedProducts.map((u) => [u.id, u])
      );
      setDbProducts((prev) =>
        prev
          ? prev.map((p) => {
              const match = byId.get(p.id);
              if (!match) return p;
              return {
                ...p,
                price: match.price,
                originalPrice: match.originalPrice,
                discount: match.discount,
                discountType: (match.discountType as any) || 'percent',
                discountEnabled: match.discountEnabled,
              };
            })
          : null
      );
    }

    const actionWord =
      action === 'pause'
        ? 'paused (set to 0% on store)'
        : action === 'resume'
        ? 'resumed'
        : 'permanently cleared to 0%';
    showToast(
      `Discounts ${actionWord} for ${updatedCount} product${updatedCount === 1 ? '' : 's'}. Welcome & Visitor Offer remains active.`
    );
  };

  // Permanent Delete Handler
  const handleConfirmDelete = async () => {
    if (!deleteModalProduct) return;
    setIsDeleting(true);

    const targetId = deleteModalProduct.id;
    const targetSlug = deleteModalProduct.slug;
    const targetName = deleteModalProduct.name;

    try {
      const res = await deleteProductAction(targetId);

      deleteProduct(targetId);
      if (targetSlug) deleteProduct(targetSlug);

      setDbProducts((prev) =>
        prev ? prev.filter((p) => p.id !== targetId && p.slug !== targetSlug) : null
      );

      setIsDeleting(false);
      setDeleteModalProduct(null);

      if (res.success) {
        showToast(`"${targetName}" permanently removed from catalogue and database.`);
      } else {
        showToast(res.error || 'Failed to delete piece from database.', 'error');
      }
    } catch (err: any) {
      console.error('[handleConfirmDelete] Error deleting piece:', err);
      setIsDeleting(false);
      showToast(err?.message || 'Error occurred during deletion.', 'error');
    }
  };

  // Top KPI card handlers
  const handleResetTopFilters = () => {
    setVisibilityFilter('all');
    setStockFilter('all');
  };

  const handleSelectVisibilityCard = (target: 'visible' | 'hidden') => {
    if (visibilityFilter === target && stockFilter === 'all') {
      setVisibilityFilter('all');
    } else {
      setVisibilityFilter(target);
      setStockFilter('all');
    }
  };

  const handleSelectStockCard = (target: 'in_stock' | 'stock_alert' | 'sold_out') => {
    if (stockFilter === target && visibilityFilter === 'all') {
      setStockFilter('all');
    } else {
      setStockFilter(target);
      setVisibilityFilter('all');
    }
  };

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setVisibilityFilter('all');
    setStockFilter('all');
    setDiscountFilter('all');
    setCustomNoteFilter('all');
  };

  // Filter and sort products across active collection (using committed stock state)
  const filteredProducts = activeProducts
    .filter((prod) => {
      const cleanSearch = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !cleanSearch ||
        prod.name.toLowerCase().includes(cleanSearch) ||
        prod.slug.toLowerCase().includes(cleanSearch) ||
        prod.categoryLabel.toLowerCase().includes(cleanSearch);

      const matchesCategory =
        selectedCategory === 'all' ||
        prod.category === selectedCategory ||
        (selectedCategory === 'more' && prod.category === 'umbrellas');

      const effective = getEffectiveProduct(prod);
      const isHidden =
        effective.isHidden !== undefined ? effective.isHidden : Boolean(prod.isHidden);

      const matchesVisibility =
        visibilityFilter === 'all'
          ? true
          : visibilityFilter === 'visible'
          ? !isHidden
          : isHidden;

      const stockBucket = getCommittedStockInfo(getCommittedStockTarget(prod)).bucket;
      const matchesStock = matchesStockFilter(stockBucket, stockFilter);

      const discountStats = getProductDiscountStats(effective);
      const matchesDiscount =
        discountFilter === 'all'
          ? true
          : discountFilter === 'active'
          ? discountStats.hasConfiguredDiscount && discountStats.discountEnabled
          : discountFilter === 'paused'
          ? discountStats.hasConfiguredDiscount && !discountStats.discountEnabled
          : !discountStats.hasConfiguredDiscount;

      const hasNote = Boolean(
        effective.hasCustomNote !== undefined ? effective.hasCustomNote : prod.hasCustomNote
      );
      const matchesCustomNote =
        customNoteFilter === 'all'
          ? true
          : customNoteFilter === 'enabled'
          ? hasNote
          : !hasNote;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesVisibility &&
        matchesStock &&
        matchesDiscount &&
        matchesCustomNote
      );
    })
    .sort((a, b) => compareInventoryProducts(a, b, sortBy, getCommittedStockTarget));

  // Effective products list for metrics & bulk modal
  const effectiveProducts = useMemo(
    () => activeProducts.map((p) => getEffectiveProduct(p)),
    [activeProducts, getEffectiveProduct]
  );

  // Metrics
  const totalItems = activeProducts.length;
  const activeDiscountCount = effectiveProducts.filter((p) => {
    const s = getProductDiscountStats(p);
    return s.hasConfiguredDiscount && s.discountEnabled;
  }).length;
  const pausedDiscountCount = effectiveProducts.filter((p) => {
    const s = getProductDiscountStats(p);
    return s.hasConfiguredDiscount && !s.discountEnabled;
  }).length;
  const noDiscountCount = effectiveProducts.filter(
    (p) => !getProductDiscountStats(p).hasConfiguredDiscount
  ).length;
  const customNoteEnabledCount = effectiveProducts.filter((p) => Boolean(p.hasCustomNote)).length;
  const customNoteDisabledCount = totalItems - customNoteEnabledCount;
  const visibleCount = activeProducts.filter((p) => {
    const eff = getEffectiveProduct(p);
    return eff.isHidden !== undefined ? !eff.isHidden : !p.isHidden;
  }).length;
  const hiddenCount = activeProducts.filter((p) => {
    const eff = getEffectiveProduct(p);
    return eff.isHidden !== undefined ? eff.isHidden : Boolean(p.isHidden);
  }).length;
  const inStockCount = activeProducts.filter(
    (p) => getCommittedStockInfo(getCommittedStockTarget(p)).bucket === 'in_stock'
  ).length;
  const lowStockCount = activeProducts.filter(
    (p) => getCommittedStockInfo(getCommittedStockTarget(p)).bucket === 'low_stock'
  ).length;
  const soldOutCount = activeProducts.filter(
    (p) => getCommittedStockInfo(getCommittedStockTarget(p)).bucket === 'sold_out'
  ).length;

  return (
    <div className="space-y-8 pb-16">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xs border shadow-2xl flex items-center space-x-3 text-xs font-medium transition-all ${
            toast.type === 'error'
              ? 'bg-red-950/95 border-red-500/50 text-red-200'
              : 'bg-[#1C1C1C] border-gold/40 text-paper'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-gold shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Header & Stock Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Inventory & Catalogue Controls
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Manage real-time inventory quantities, stock status, seasonal prices, badge ribbons, and catalogue deletions.
          </p>
        </div>

        <div className="flex items-center space-x-3 flex-wrap gap-y-2">
          <button
            type="button"
            onClick={() => setIsBulkCustomNoteOpen(true)}
            className="px-4 py-2 bg-[#1C1C1C] hover:bg-[#252525] border border-gold/40 hover:border-gold text-gold-light hover:text-gold font-semibold rounded-xs transition-colors flex items-center space-x-2 text-xs shadow-sm cursor-pointer"
          >
            <PenLine className="w-4 h-4 text-gold" />
            <span>Custom Instructions</span>
            <span className="px-1.5 py-0.2 rounded-xs bg-gold/15 text-gold-light border border-gold/30 text-[10px] font-mono">
              {customNoteEnabledCount} on
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsBulkDiscountOpen(true)}
            className="px-4 py-2 bg-[#1C1C1C] hover:bg-[#252525] border border-gold/40 hover:border-gold text-gold-light hover:text-gold font-semibold rounded-xs transition-colors flex items-center space-x-2 text-xs shadow-sm cursor-pointer"
          >
            <Percent className="w-4 h-4 text-gold" />
            <span>Manage Discounts</span>
            {pausedDiscountCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-xs bg-amber-950/80 text-amber-300 border border-amber-500/40 text-[10px] font-mono">
                {pausedDiscountCount} off
              </span>
            )}
          </button>

          <Link
            href="/admin/inventory/new"
            className="px-4 py-2 bg-gold hover:bg-gold-light text-ink font-bold rounded-xs transition-colors flex items-center space-x-2 text-xs shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </Link>
        </div>
      </div>

      {/* Stock & Visibility Summary Cards */}
      <InventoryMetricsHeader
        totalItems={totalItems}
        visibleCount={visibleCount}
        hiddenCount={hiddenCount}
        inStockCount={inStockCount}
        lowStockCount={lowStockCount}
        soldOutCount={soldOutCount}
        visibilityFilter={visibilityFilter}
        stockFilter={stockFilter}
        onResetTopFilters={handleResetTopFilters}
        onSelectVisibilityCard={handleSelectVisibilityCard}
        onSelectStockCard={handleSelectStockCard}
      />

      {/* Search & Category Filter */}
      <InventoryFiltersBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        visibilityFilter={visibilityFilter}
        onVisibilityChange={setVisibilityFilter}
        stockFilter={stockFilter}
        onStockFilterChange={setStockFilter}
        inStockCount={inStockCount}
        lowStockCount={lowStockCount}
        soldOutCount={soldOutCount}
        discountFilter={discountFilter}
        onDiscountFilterChange={setDiscountFilter}
        activeDiscountCount={activeDiscountCount}
        pausedDiscountCount={pausedDiscountCount}
        noDiscountCount={noDiscountCount}
        customNoteFilter={customNoteFilter}
        onCustomNoteFilterChange={setCustomNoteFilter}
        customNoteEnabledCount={customNoteEnabledCount}
        customNoteDisabledCount={customNoteDisabledCount}
        activeProducts={activeProducts}
        visibleCount={visibleCount}
        hiddenCount={hiddenCount}
      />

      {/* Products List */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-paper/60 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              {isLoading ? 'Synchronizing catalogue...' : `Showing ${filteredProducts.length} items`}
            </span>

            {stockFilter !== 'all' && (
              <span className="inline-flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded-xs bg-rose-950/50 text-rose-200 border border-rose-500/40 font-medium">
                <span>Stock: {STOCK_FILTER_LABELS[stockFilter]}</span>
                <button
                  type="button"
                  onClick={() => setStockFilter('all')}
                  aria-label="Clear stock filter"
                  className="text-rose-300 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            <label className="inline-flex items-center gap-1.5 text-[11px] bg-[#1C1C1C] border border-gold/30 hover:border-gold/60 text-gold-light rounded-xs px-2.5 py-1 transition-colors">
              <ArrowUpDown className="w-3 h-3 text-gold shrink-0" />
              <span className="sr-only">Sort inventory products</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as InventorySortOption)}
                className="bg-transparent text-gold-light text-[11px] font-medium focus:outline-none cursor-pointer"
              >
                <option value="newest" className="bg-[#171717] text-paper">
                  Sort: Added date (newest first)
                </option>
                <option value="stock_urgent" className="bg-[#171717] text-paper">
                  Sort: Stock alerts first (Sold Out → Low)
                </option>
                <option value="stock_low_to_high" className="bg-[#171717] text-paper">
                  Sort: Stock qty (low to high)
                </option>
                <option value="stock_high_to_low" className="bg-[#171717] text-paper">
                  Sort: Stock qty (high to low)
                </option>
                <option value="name_asc" className="bg-[#171717] text-paper">
                  Sort: Name (A → Z)
                </option>
              </select>
            </label>
          </div>
          <span className="text-[11px] hidden sm:inline">
            100% Still-Life photography on warm stone plinths
          </span>
        </div>

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3 bg-[#171717] border border-white/10 rounded-xs">
            <Loader2 className="w-6 h-6 text-gold animate-spin" />
            <p className="text-xs text-paper/50">Fetching inventory from database...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center bg-[#171717] border border-white/10 rounded-xs space-y-3">
            <Package className="w-8 h-8 text-paper/30 mx-auto" />
            <p className="text-sm text-paper/80 font-medium">
              {stockFilter === 'sold_out'
                ? 'No sold-out products found'
                : stockFilter === 'stock_alert'
                ? 'No stock alerts right now'
                : stockFilter === 'low_stock'
                ? 'No low-stock products found'
                : stockFilter === 'in_stock'
                ? 'No in-stock products match your active filters'
                : 'No products match your search or filter'}
            </p>
            <p className="text-xs text-paper/40">
              {stockFilter === 'sold_out' || stockFilter === 'stock_alert' || stockFilter === 'low_stock'
                ? 'All matching designs currently have healthy inventory, or try clearing other active filters.'
                : 'Try clearing the search query or switching categories.'}
            </p>
            {(selectedCategory !== 'all' ||
              visibilityFilter !== 'all' ||
              stockFilter !== 'all' ||
              discountFilter !== 'all' ||
              customNoteFilter !== 'all' ||
              searchQuery.trim() !== '') && (
              <div>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="px-3.5 py-1.5 bg-[#222222] hover:bg-gold hover:text-ink border border-white/15 hover:border-gold text-paper/80 text-xs font-medium rounded-xs transition-colors cursor-pointer"
                >
                  Reset all filters
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredProducts.map((prod) => {
              const effective = getEffectiveProduct(prod);
              const isProductHidden =
                effective.isHidden !== undefined ? effective.isHidden : Boolean(prod.isHidden);
              const isEditingPrice = editingPriceId === prod.id;
              const isSavingPrice = savingPriceId === prod.id;
              const isSavedPrice = savedSuccessId === prod.id;
              const stockState = stockInputs[prod.id] || getStockState(prod);

              const isCustomPiece =
                customProducts.some((cp) => cp.id === prod.id || cp.slug === prod.slug) ||
                (dbProducts &&
                  !CATEGORIES.some((c) => c.slug === prod.category && prod.id.length < 15));

              return (
                <InventoryProductCard
                  key={prod.id}
                  product={prod}
                  effectiveProduct={effective}
                  isCustomPiece={Boolean(isCustomPiece)}
                  isProductHidden={isProductHidden}
                  onToggleVisibility={handleToggleVisibility}
                  isTogglingVisibility={togglingVisibilityId === prod.id}
                  hasCustomNote={Boolean(
                    effective.hasCustomNote !== undefined ? effective.hasCustomNote : prod.hasCustomNote
                  )}
                  onToggleCustomNote={handleToggleCustomNote}
                  isTogglingCustomNote={togglingCustomNoteId === prod.id}
                  onToggleBadge={handleToggleBadge}
                  isEditingPrice={isEditingPrice}
                  onStartEditPrice={handleStartEditPrice}
                  onCancelEditPrice={() => setEditingPriceId(null)}
                  basePriceInput={basePriceInput}
                  onBasePriceChange={setBasePriceInput}
                  discountInput={discountInput}
                  onDiscountChange={setDiscountInput}
                  discountTypeInput={discountTypeInput}
                  onDiscountTypeToggle={() =>
                    setDiscountTypeInput((prev) => (prev === 'percent' ? 'flat' : 'percent'))
                  }
                  discountEnabledInput={discountEnabledInput}
                  onDiscountEnabledToggle={() =>
                    setDiscountEnabledInput((prev) => !prev)
                  }
                  onQuickToggleDiscount={handleQuickToggleDiscount}
                  isTogglingDiscount={togglingDiscountId === prod.id}
                  onSavePrice={handleSavePrice}
                  isSavingPrice={isSavingPrice}
                  isSavedPrice={isSavedPrice}
                  stockState={stockState}
                  onStockModeChange={handleStockModeChange}
                  onStockQtyChange={handleStockQtyChange}
                  onQuickPreset={handleQuickPreset}
                  onSaveStock={handleSaveStock}
                  onOpenDeleteModal={setDeleteModalProduct}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Luxury Deletion Confirmation Modal */}
      <ProductDeleteModal
        product={deleteModalProduct}
        isOpen={Boolean(deleteModalProduct)}
        onClose={() => setDeleteModalProduct(null)}
        onConfirmDelete={handleConfirmDelete}
        isDeleting={isDeleting}
      />

      {/* Bulk Discount & Offer Control Modal */}
      <BulkDiscountModal
        isOpen={isBulkDiscountOpen}
        onClose={() => setIsBulkDiscountOpen(false)}
        products={effectiveProducts}
        onApplied={handleBulkDiscountsApplied}
      />

      {/* Bulk Custom Instructions Show/Hide Modal */}
      <BulkCustomInstructionsModal
        isOpen={isBulkCustomNoteOpen}
        onClose={() => setIsBulkCustomNoteOpen(false)}
        products={effectiveProducts}
        onApplied={handleBulkCustomNotesApplied}
      />
    </div>
  );
}

export default function AdminInventoryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[400px] flex items-center justify-center text-xs text-gold-light/60 uppercase tracking-widest">
          Loading Inventory Controls...
        </div>
      }
    >
      <AdminInventoryContent />
    </Suspense>
  );
}
