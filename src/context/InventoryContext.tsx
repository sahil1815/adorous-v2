'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { PRODUCTS } from '@/data/catalogue';
import { Product, ProductCategory } from '@/types';
import { getAllProducts } from '@/app/actions/productActions';

export interface ProductOverride {
  stockStatus?: 'in_stock' | 'low_stock' | 'sold_out';
  isNewDrop?: boolean;
  isBestseller?: boolean;
  price?: number;
  originalPrice?: number | null;
  discount?: number | null;
  discountType?: 'percent' | 'flat';
  discountEnabled?: boolean;
  isHidden?: boolean;
  hasCustomNote?: boolean;
  customNotePrompt?: string | null;
}

export interface CustomNoteSyncItem {
  id: string;
  slug: string;
  hasCustomNote: boolean;
  customNotePrompt: string | null;
}

export interface DiscountSyncItem {
  id: string;
  slug: string;
  price: number;
  originalPrice: number | null;
  discount: number | null;
  discountType: string | null;
  discountEnabled: boolean;
}

interface InventoryContextType {
  overrides: Record<string, ProductOverride>;
  customProducts: Product[];
  allProducts: Product[];
  refreshProducts: () => Promise<void>;
  addProduct: (product: Omit<Product, 'id'> & { id?: string }) => Product;
  updateProduct: (product: Product) => void;
  deleteProduct: (productId: string) => void;
  updateProductStock: (productId: string, stockStatus: 'in_stock' | 'low_stock' | 'sold_out') => void;
  syncProductsAfterOrderChange: (productIds?: string[]) => Promise<void>;
  updateProductBadges: (productId: string, badges: { isNewDrop?: boolean; isBestseller?: boolean }) => void;
  updateProductPrice: (
    productId: string,
    price: number,
    originalPrice?: number | null,
    discount?: number | null,
    discountType?: 'percent' | 'flat' | null,
    discountEnabled?: boolean
  ) => void;
  applyDiscountUpdates: (updates: DiscountSyncItem[]) => void;
  updateProductCustomNote: (productId: string, hasCustomNote: boolean, customNotePrompt?: string | null) => void;
  applyCustomNoteUpdates: (updates: CustomNoteSyncItem[]) => void;
  updateProductVisibility: (productId: string, isHidden: boolean) => void;
  resetInventoryOverrides: () => void;
  getEffectiveProduct: (product: Product) => Product;
  getProductBySlug: (category: string, slug: string, allowHidden?: boolean) => Product | undefined;
}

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
    price: Math.round(Number(p.price)),
    originalPrice: p.originalPrice ? Math.round(Number(p.originalPrice)) : null,
    discount: p.discount ? Math.round(Number(p.discount)) : null,
    discountType: p.discountType || 'percent',
    discountEnabled: p.discountEnabled !== false,
    stockQty: p.stockQty ?? null,
    inStock: p.inStock ?? true,
    isNewDrop: p.isNewDrop ?? false,
    isBestseller: p.isBestseller ?? false,
    isGiftPick: p.isGiftPick ?? false,
    featuredRank: p.featuredRank ?? 999,
    description: p.description || '',
    details: Array.isArray(p.details)
      ? p.details.map((d: any) => (typeof d === 'string' ? d : d.text))
      : [],
    piecesIncluded: Array.isArray(p.piecesIncluded)
      ? p.piecesIncluded.map((pi: any) => (typeof pi === 'string' ? pi : pi.text))
      : [],
    complimentaryItem: p.complimentaryItem ?? null,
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
    hasCustomNote: p.hasCustomNote,
    customNotePrompt: p.customNotePrompt,
    hasSetPricing: p.hasSetPricing,
    setPricingBanner: p.setPricingBanner,
    setTiers: p.setTiers,
    showSetPriceInButtons: p.showSetPriceInButtons,
    actualPricePosition: p.actualPricePosition,
    unitPriceHeaderPrompt: p.unitPriceHeaderPrompt,
    featuredImage: p.featuredImage,
    galleryImages: Array.isArray(p.galleryImages)
      ? p.galleryImages.map((g: any) => (typeof g === 'string' ? g : g.url))
      : [p.featuredImage],
    isHidden: Boolean(p.isHidden),
    seoKeywords: Array.isArray(p.seoKeywords)
      ? p.seoKeywords
      : (p.seoKeywords ? p.seoKeywords.split(',') : []),
    createdAt: p.createdAt
      ? (p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt))
      : undefined,
    updatedAt: p.updatedAt
      ? (p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt))
      : undefined,
  };
}

const InventoryContext = createContext<InventoryContextType | undefined>(undefined);

const INVENTORY_STORAGE_KEY = 'adorous_inventory_overrides';
const CUSTOM_PRODUCTS_STORAGE_KEY = 'adorous_custom_products';
const DELETED_PRODUCTS_STORAGE_KEY = 'adorous_deleted_products';

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const [overrides, setOverrides] = useState<Record<string, ProductOverride>>({});
  const [customProducts, setCustomProducts] = useState<Product[]>([]);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    try {
      const storedOverrides = localStorage.getItem(INVENTORY_STORAGE_KEY);
      if (storedOverrides) {
        setOverrides(JSON.parse(storedOverrides));
      }

      const storedCustom = localStorage.getItem(CUSTOM_PRODUCTS_STORAGE_KEY);
      if (storedCustom) {
        setCustomProducts(JSON.parse(storedCustom));
      }

      const storedDeleted = localStorage.getItem(DELETED_PRODUCTS_STORAGE_KEY);
      if (storedDeleted) {
        setDeletedIds(JSON.parse(storedDeleted));
      }
    } catch (e) {
      console.error('Failed to load inventory data from localStorage', e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const saveOverrides = (newOverrides: Record<string, ProductOverride>) => {
    setOverrides(newOverrides);
    try {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(newOverrides));
    } catch (e) {
      console.error(e);
    }
  };

  const saveCustomProducts = (products: Product[]) => {
    setCustomProducts(products);
    try {
      localStorage.setItem(CUSTOM_PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch (e) {
      console.error(e);
    }
  };

  const addProduct = (newProdData: Omit<Product, 'id'> & { id?: string }): Product => {
    const id = newProdData.id || `custom-prod-${Date.now()}`;
    const product: Product = {
      ...newProdData,
      id,
      createdAt: (newProdData as any).createdAt || new Date().toISOString(),
    };

    const updated = [product, ...customProducts];
    saveCustomProducts(updated);
    setTimeout(() => {
      refreshProducts();
    }, 500);
    return product;
  };

  const updateProduct = (updatedProd: Product) => {
    if (overrides[updatedProd.id]) {
      const nextOverrides = { ...overrides };
      const cleaned = { ...nextOverrides[updatedProd.id] };
      delete cleaned.price;
      delete cleaned.originalPrice;
      delete cleaned.discount;
      delete cleaned.discountType;
      delete cleaned.discountEnabled;
      delete cleaned.hasCustomNote;
      delete cleaned.customNotePrompt;
      nextOverrides[updatedProd.id] = cleaned;
      saveOverrides(nextOverrides);
    }
    if (customProducts.some((p) => p.id === updatedProd.id)) {
      const updated = customProducts.map((p) => (p.id === updatedProd.id ? updatedProd : p));
      saveCustomProducts(updated);
    }
    setDbProducts((prev) => {
      if (!prev) return prev;
      return prev.map((p) => (p.id === updatedProd.id ? updatedProd : p));
    });
    setTimeout(() => {
      refreshProducts();
    }, 500);
  };

  const deleteProduct = (productId: string) => {
    setDeletedIds((prev) => {
      const next = Array.from(new Set([...prev, productId]));
      try {
        localStorage.setItem(DELETED_PRODUCTS_STORAGE_KEY, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });

    const updated = customProducts.filter((p) => p.id !== productId && p.slug !== productId);
    saveCustomProducts(updated);

    // Remove override if present
    if (overrides[productId]) {
      const { [productId]: _, ...rest } = overrides;
      saveOverrides(rest);
    }

    setTimeout(() => {
      refreshProducts();
    }, 500);
  };

  const updateProductStock = (
    productId: string,
    stockStatus: 'in_stock' | 'low_stock' | 'sold_out'
  ) => {
    const current = overrides[productId] || { stockStatus: 'in_stock' };
    saveOverrides({
      ...overrides,
      [productId]: {
        ...current,
        stockStatus,
      },
    });
  };

  const clearStaleStockOverrides = (
    targetIds?: string[],
    freshDbProducts?: Product[]
  ) => {
    setOverrides((prev) => {
      let changed = false;
      const next: Record<string, ProductOverride> = { ...prev };

      if (Array.isArray(targetIds) && targetIds.length > 0) {
        for (const id of targetIds) {
          if (next[id] && next[id].stockStatus !== undefined) {
            const cleaned = { ...next[id] };
            delete cleaned.stockStatus;
            if (Object.keys(cleaned).length === 0) {
              delete next[id];
            } else {
              next[id] = cleaned;
            }
            changed = true;
          }
        }
      } else if (freshDbProducts && freshDbProducts.length > 0) {
        const dbMap = new Map(freshDbProducts.map((p) => [p.id, p]));
        for (const [id, ov] of Object.entries(next)) {
          if (ov.stockStatus === undefined) continue;
          const dbProd = dbMap.get(id);
          if (!dbProd) continue;
          const dbInStock =
            (dbProd.inStock ?? true) &&
            (dbProd.stockQty === null || dbProd.stockQty === undefined || dbProd.stockQty > 0);
          const overrideSoldOut = ov.stockStatus === 'sold_out';
          if (overrideSoldOut === dbInStock) {
            const cleaned = { ...ov };
            delete cleaned.stockStatus;
            if (Object.keys(cleaned).length === 0) {
              delete next[id];
            } else {
              next[id] = cleaned;
            }
            changed = true;
          }
        }
      } else {
        for (const [id, ov] of Object.entries(next)) {
          if (ov.stockStatus !== undefined) {
            const cleaned = { ...ov };
            delete cleaned.stockStatus;
            if (Object.keys(cleaned).length === 0) {
              delete next[id];
            } else {
              next[id] = cleaned;
            }
            changed = true;
          }
        }
      }

      if (!changed) return prev;
      try {
        localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const updateProductBadges = (
    productId: string,
    badges: { isNewDrop?: boolean; isBestseller?: boolean }
  ) => {
    const current = overrides[productId] || { stockStatus: 'in_stock' };
    saveOverrides({
      ...overrides,
      [productId]: {
        ...current,
        ...badges,
      },
    });
  };

  const updateProductPrice = (
    productId: string,
    price: number,
    originalPrice?: number | null,
    discount?: number | null,
    discountType?: 'percent' | 'flat' | null,
    discountEnabled?: boolean
  ) => {
    const current = overrides[productId] || { stockStatus: 'in_stock' };
    saveOverrides({
      ...overrides,
      [productId]: {
        ...current,
        price: Math.round(price),
        originalPrice: originalPrice !== undefined && originalPrice !== null ? Math.round(originalPrice) : null,
        discount: discount !== undefined && discount !== null ? Math.round(Number(discount)) : null,
        discountType: discountType || 'percent',
        discountEnabled: discountEnabled !== undefined ? discountEnabled : current.discountEnabled,
      },
    });
  };

  const applyDiscountUpdates = (updates: DiscountSyncItem[]) => {
    if (!updates || updates.length === 0) return;
    const byId = new Map<string, DiscountSyncItem>();
    const bySlug = new Map<string, DiscountSyncItem>();
    updates.forEach((u) => {
      byId.set(u.id, u);
      if (u.slug) bySlug.set(u.slug, u);
    });

    // Clear stale price overrides so authoritative DB values take precedence
    const nextOverrides = { ...overrides };
    let overridesChanged = false;
    for (const u of updates) {
      if (nextOverrides[u.id]) {
        const cleaned = { ...nextOverrides[u.id] };
        delete cleaned.price;
        delete cleaned.originalPrice;
        delete cleaned.discount;
        delete cleaned.discountType;
        delete cleaned.discountEnabled;
        nextOverrides[u.id] = cleaned;
        overridesChanged = true;
      }
    }
    if (overridesChanged) {
      saveOverrides(nextOverrides);
    }

    if (customProducts.length > 0) {
      let customChanged = false;
      const updatedCustom = customProducts.map((p) => {
        const match = byId.get(p.id) || bySlug.get(p.slug);
        if (!match) return p;
        customChanged = true;
        return {
          ...p,
          price: match.price,
          originalPrice: match.originalPrice,
          discount: match.discount,
          discountType: (match.discountType as any) || 'percent',
          discountEnabled: match.discountEnabled,
        };
      });
      if (customChanged) saveCustomProducts(updatedCustom);
    }

    setDbProducts((prev) => {
      if (!prev) return prev;
      return prev.map((p) => {
        const match = byId.get(p.id) || bySlug.get(p.slug);
        if (!match) return p;
        return {
          ...p,
          price: match.price,
          originalPrice: match.originalPrice,
          discount: match.discount,
          discountType: (match.discountType as any) || 'percent',
          discountEnabled: match.discountEnabled,
        };
      });
    });
  };

  const updateProductCustomNote = (
    productId: string,
    hasCustomNote: boolean,
    customNotePrompt?: string | null
  ) => {
    const current = overrides[productId] || { stockStatus: 'in_stock' };
    saveOverrides({
      ...overrides,
      [productId]: {
        ...current,
        hasCustomNote,
        ...(customNotePrompt !== undefined ? { customNotePrompt } : {}),
      },
    });

    if (customProducts.some((p) => p.id === productId || p.slug === productId)) {
      const updated = customProducts.map((p) =>
        p.id === productId || p.slug === productId
          ? {
              ...p,
              hasCustomNote,
              ...(customNotePrompt !== undefined ? { customNotePrompt } : {}),
            }
          : p
      );
      saveCustomProducts(updated);
    }

    setDbProducts((prev) => {
      if (!prev) return prev;
      return prev.map((p) =>
        p.id === productId || p.slug === productId
          ? {
              ...p,
              hasCustomNote,
              ...(customNotePrompt !== undefined ? { customNotePrompt } : {}),
            }
          : p
      );
    });
  };

  const applyCustomNoteUpdates = (updates: CustomNoteSyncItem[]) => {
    if (!updates || updates.length === 0) return;
    const byId = new Map<string, CustomNoteSyncItem>();
    const bySlug = new Map<string, CustomNoteSyncItem>();
    updates.forEach((u) => {
      byId.set(u.id, u);
      if (u.slug) bySlug.set(u.slug, u);
    });

    const nextOverrides = { ...overrides };
    let overridesChanged = false;
    for (const u of updates) {
      if (nextOverrides[u.id]) {
        const cleaned = { ...nextOverrides[u.id] };
        delete cleaned.hasCustomNote;
        delete cleaned.customNotePrompt;
        nextOverrides[u.id] = cleaned;
        overridesChanged = true;
      }
    }
    if (overridesChanged) {
      saveOverrides(nextOverrides);
    }

    if (customProducts.length > 0) {
      let customChanged = false;
      const updatedCustom = customProducts.map((p) => {
        const match = byId.get(p.id) || bySlug.get(p.slug);
        if (!match) return p;
        customChanged = true;
        return {
          ...p,
          hasCustomNote: match.hasCustomNote,
          customNotePrompt: match.customNotePrompt,
        };
      });
      if (customChanged) saveCustomProducts(updatedCustom);
    }

    setDbProducts((prev) => {
      if (!prev) return prev;
      return prev.map((p) => {
        const match = byId.get(p.id) || bySlug.get(p.slug);
        if (!match) return p;
        return {
          ...p,
          hasCustomNote: match.hasCustomNote,
          customNotePrompt: match.customNotePrompt,
        };
      });
    });
  };

  const updateProductVisibility = (productId: string, isHidden: boolean) => {
    const current = overrides[productId] || { stockStatus: 'in_stock' };
    saveOverrides({
      ...overrides,
      [productId]: {
        ...current,
        isHidden,
      },
    });

    if (customProducts.some((p) => p.id === productId || p.slug === productId)) {
      const updated = customProducts.map((p) =>
        p.id === productId || p.slug === productId ? { ...p, isHidden } : p
      );
      saveCustomProducts(updated);
    }
    setDbProducts((prev) => {
      if (!prev) return prev;
      return prev.map((p) =>
        p.id === productId || p.slug === productId ? { ...p, isHidden } : p
      );
    });
    setTimeout(() => {
      refreshProducts();
    }, 500);
  };

  const resetInventoryOverrides = () => {
    setOverrides({});
    setCustomProducts([]);
    setDeletedIds([]);
    try {
      localStorage.removeItem(INVENTORY_STORAGE_KEY);
      localStorage.removeItem(CUSTOM_PRODUCTS_STORAGE_KEY);
      localStorage.removeItem(DELETED_PRODUCTS_STORAGE_KEY);
    } catch (e) {
      console.error(e);
    }
  };

  const getEffectiveProduct = (product: Product): Product => {
    const override = overrides[product.id];
    let effective = product;
    if (override) {
      effective = {
        ...product,
        price: override.price !== undefined ? override.price : product.price,
        originalPrice: override.originalPrice !== undefined ? override.originalPrice : product.originalPrice,
        discount: override.discount !== undefined ? override.discount : product.discount,
        discountType: override.discountType !== undefined ? override.discountType : product.discountType,
        discountEnabled: override.discountEnabled !== undefined ? override.discountEnabled : (product.discountEnabled !== false),
        isNewDrop: override.isNewDrop !== undefined ? override.isNewDrop : product.isNewDrop,
        isBestseller: override.isBestseller !== undefined ? override.isBestseller : product.isBestseller,
        inStock:
          override.stockStatus !== undefined
            ? override.stockStatus !== 'sold_out'
            : product.inStock,
        stockQty:
          override.stockStatus === 'sold_out' ? 0 : product.stockQty,
        isHidden: override.isHidden !== undefined ? override.isHidden : product.isHidden,
        hasCustomNote: override.hasCustomNote !== undefined ? override.hasCustomNote : product.hasCustomNote,
        customNotePrompt: override.customNotePrompt !== undefined ? override.customNotePrompt : product.customNotePrompt,
      };
    }

    // Ensure colorways stay synchronized with overall product stock state
    if (effective.inStock && (effective.stockQty === null || effective.stockQty === undefined || effective.stockQty > 0)) {
      if (effective.colorways && effective.colorways.length === 1 && !effective.colorways[0].inStock) {
        effective = {
          ...effective,
          colorways: effective.colorways.map((cw) => ({ ...cw, inStock: true })),
        };
      } else if (effective.colorways && effective.colorways.length > 1 && effective.colorways.every((c) => !c.inStock)) {
        effective = {
          ...effective,
          colorways: effective.colorways.map((cw) => ({ ...cw, inStock: true })),
        };
      }
    } else if (!effective.inStock || effective.stockQty === 0) {
      if (effective.colorways && effective.colorways.some((c) => c.inStock)) {
        effective = {
          ...effective,
          colorways: effective.colorways.map((cw) => ({ ...cw, inStock: false })),
        };
      }
    }

    return effective;
  };

  const [dbProducts, setDbProducts] = useState<Product[] | null>(null);

  const refreshProducts = async () => {
    try {
      const isAdminOrPreview =
        typeof window !== 'undefined' &&
        (window.location.pathname.startsWith('/admin') ||
          window.location.pathname.startsWith('/preview'));
      const endpoint = isAdminOrPreview
        ? '/api/products?includeHidden=true'
        : '/api/products';
      const res = await fetch(endpoint, { cache: 'no-store' });
      const data = await res.json();
      if (data.success && Array.isArray(data.products) && data.products.length > 0) {
        const mapped = data.products.map(fromDbProduct);
        setDbProducts(mapped);
        clearStaleStockOverrides(undefined, mapped);
        return;
      }
      const serverProducts = await getAllProducts(isAdminOrPreview);
      if (serverProducts) {
        const mapped = serverProducts.map(fromDbProduct);
        setDbProducts(mapped);
        clearStaleStockOverrides(undefined, mapped);
      }
    } catch (e) {
      console.warn('[InventoryContext] Could not load products from DB:', e);
    }
  };

  const syncProductsAfterOrderChange = async (productIds?: string[]) => {
    clearStaleStockOverrides(productIds);
    await refreshProducts();
  };

  useEffect(() => {
    refreshProducts();
  }, []);

  // Authoritative list: when PostgreSQL products have loaded, they are the primary source of truth!
  // Fall back to PRODUCTS catalogue while dbProducts is still loading or offline
  const allProducts: Product[] = dbProducts !== null && dbProducts.length > 0 ? dbProducts : PRODUCTS;

  const getProductBySlug = (category: string, slug: string, allowHidden = false): Product | undefined => {
    const cleanSlug = slug ? slug.toLowerCase().trim() : '';
    const cleanCategory = category ? category.toLowerCase().trim() : '';

    const found = allProducts.find((p: Product) => {
      const pSlug = p.slug.toLowerCase().trim();
      const pCat = p.category.toLowerCase().trim();
      const catMatches =
        !cleanCategory ||
        pCat === cleanCategory ||
        (cleanCategory === 'more' && pCat === 'umbrellas') ||
        (cleanCategory === 'umbrellas' && pCat === 'more');
      return pSlug === cleanSlug && catMatches;
    });

    if (!found) {
      const cleanTarget = cleanSlug.replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
      const fuzzy = allProducts.find((p: Product) => {
        const norm = p.slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
        return norm === cleanTarget || (cleanTarget.length > 8 && (norm.includes(cleanTarget) || cleanTarget.includes(norm)));
      });
      if (fuzzy) {
        if (!allowHidden && fuzzy.isHidden) return undefined;
        return getEffectiveProduct(fuzzy);
      }
      return undefined;
    }
    if (found.isHidden && !allowHidden) return undefined;
    return getEffectiveProduct(found);
  };

  return (
    <InventoryContext.Provider
      value={{
        overrides,
        customProducts,
        allProducts,
        refreshProducts,
        addProduct,
        updateProduct,
        deleteProduct,
        updateProductStock,
        syncProductsAfterOrderChange,
        updateProductBadges,
        updateProductPrice,
        applyDiscountUpdates,
        updateProductCustomNote,
        applyCustomNoteUpdates,
        updateProductVisibility,
        resetInventoryOverrides,
        getEffectiveProduct,
        getProductBySlug,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory() {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error('useInventory must be used within an InventoryProvider');
  }
  return context;
}
