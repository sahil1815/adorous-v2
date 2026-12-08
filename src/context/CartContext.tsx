'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Product, Colorway, CartItem } from '@/types';
import { event as trackFbEvent } from '@/lib/fpixel';
import { trackAddToCart } from '@/lib/gtag';
import { syncCartProductsAction, SyncedCartProduct } from '@/app/actions/productActions';
import { isColorwayOutOfStock } from '@/lib/productStock';
import { sanitizeCustomNoteValue } from '@/lib/customInstructions';

interface CartContextType {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (product: Product, selectedColor: Colorway, selectedSize?: string, quantity?: number, customNote?: string, selectedSet?: string) => void;
  addMultipleItems: (
    itemsToAdd: { product: Product; selectedColor: Colorway; selectedSize?: string; quantity: number; customNote?: string; selectedSet?: string }[],
    openDrawer?: boolean
  ) => void;
  addToCart: (product: Product, selectedColor?: Colorway, selectedSize?: string, quantity?: number, customNote?: string, selectedSet?: string) => void;
  removeItem: (productId: string, colorId: string, size?: string, customNote?: string, selectedSet?: string) => void;
  updateQuantity: (productId: string, colorId: string, quantity: number, size?: string, customNote?: string, selectedSet?: string) => void;
  updateItemColor: (productId: string, oldColorId: string, newColor: Colorway, size?: string, customNote?: string, selectedSet?: string) => void;
  updateItemNote: (productId: string, colorId: string, newNote: string, size?: string, oldCustomNote?: string, selectedSet?: string) => void;
  clearCart: () => void;
  refreshCart: () => Promise<void>;
  isSyncing: boolean;
  hasOutOfStockItems: boolean;
  totalItems: number;
  subtotal: number;
  freeShippingThreshold: number;
  remainingForFreeShipping: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const FREE_SHIPPING_THRESHOLD = 2000;

const DEFAULT_COLORWAY: Colorway = {
  id: 'standard',
  name: 'Standard',
  hex: '#C6A96E',
  inStock: true,
};

const FALLBACK_PRODUCT_IMAGE = '/images/hero/hero-still-life.jpg';

/**
 * Validates and normalizes cart items hydrated from localStorage so malformed,
 * partial, or legacy browser storage entries can never crash CartDrawer or Checkout.
 */
function sanitizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: CartItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<CartItem>;
    const prod = item.product as Partial<Product> | undefined;
    if (!prod || typeof prod !== 'object' || (!prod.id && !prod.slug)) continue;

    const safeColorways: Colorway[] = Array.isArray(prod.colorways)
      ? prod.colorways.filter((c): c is Colorway => Boolean(c && typeof c === 'object' && (c.id || c.name)))
      : [];

    const rawColor = item.selectedColor as Partial<Colorway> | undefined;
    const safeColor: Colorway =
      rawColor && typeof rawColor === 'object'
        ? {
            ...DEFAULT_COLORWAY,
            ...rawColor,
            id: String(rawColor.id || rawColor.name || safeColorways[0]?.id || DEFAULT_COLORWAY.id),
            name: String(rawColor.name || safeColorways[0]?.name || DEFAULT_COLORWAY.name),
            hex: String(rawColor.hex || safeColorways[0]?.hex || DEFAULT_COLORWAY.hex),
            inStock: rawColor.inStock !== false,
            image: typeof rawColor.image === 'string' && rawColor.image.trim() ? rawColor.image : null,
          }
        : safeColorways[0] || DEFAULT_COLORWAY;

    const safeFeaturedImage =
      (typeof prod.featuredImage === 'string' && prod.featuredImage.trim()) ||
      safeColor.image ||
      FALLBACK_PRODUCT_IMAGE;

    const safeProduct: Product = {
      ...(prod as Product),
      id: String(prod.id || prod.slug),
      slug: String(prod.slug || prod.id),
      name: String(prod.name || 'Boutique Piece'),
      price: Number.isFinite(Number(prod.price)) ? Number(prod.price) : 0,
      featuredImage: safeFeaturedImage,
      colorways: safeColorways.length > 0 ? safeColorways : [safeColor],
    };

    const qty = Number(item.quantity);
    valid.push({
      product: safeProduct,
      selectedColor: safeColor,
      selectedSize: typeof item.selectedSize === 'string' ? item.selectedSize : undefined,
      selectedSet: typeof item.selectedSet === 'string' ? item.selectedSet : undefined,
      customNote: typeof item.customNote === 'string' ? item.customNote : undefined,
      quantity: Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1,
    });
  }

  return valid;
}

/**
 * Robust canonical deduplication key for cart items.
 * Matches by product URL/slug (or ID) + colorway colorId (or name/ID) + size + custom note.
 * Prevents duplicate items when colorway internal UUIDs change between DB restores or catalogue updates.
 */
function getCartItemKey(
  product: { id?: string; slug?: string } | undefined,
  selectedColor: { id?: string; colorId?: string; name?: string } | undefined,
  size?: string,
  customNote?: string,
  selectedSet?: string
): string {
  const prodKey = (product?.slug || product?.id || '').trim().toLowerCase();
  const colorKey = (selectedColor?.colorId || selectedColor?.name || selectedColor?.id || '').trim().toLowerCase();
  const sizeKey = (size || 'default').trim().toLowerCase();
  const setKey = (selectedSet || 'default').trim().toLowerCase();
  const noteKey = (customNote || '').trim();
  return `${prodKey}::${colorKey}::${sizeKey}::${setKey}::${noteKey}`;
}

/**
 * Flexible matcher for removing or updating items in cart.
 */
function matchesCartItem(
  item: CartItem,
  productIdOrSlug: string,
  colorIdOrName: string,
  size?: string,
  customNote?: string,
  selectedSet?: string
): boolean {
  const targetProd = productIdOrSlug.trim().toLowerCase();
  const prodMatches =
    item.product.id.toLowerCase() === targetProd ||
    Boolean(item.product.slug && item.product.slug.toLowerCase() === targetProd);

  const targetColor = colorIdOrName.trim().toLowerCase();
  const itemColorId = ((item.selectedColor as any).colorId || '').trim().toLowerCase();
  const itemColorName = (item.selectedColor.name || '').trim().toLowerCase();
  const itemColorUuid = (item.selectedColor.id || '').trim().toLowerCase();
  const colorMatches =
    itemColorUuid === targetColor ||
    itemColorId === targetColor ||
    itemColorName === targetColor;

  const sizeMatches = (item.selectedSize || undefined) === (size || undefined);
  const noteMatches =
    customNote === undefined ||
    (item.customNote?.trim() || undefined) === (customNote?.trim() || undefined);
  const setMatches =
    selectedSet === undefined ||
    (item.selectedSet?.trim() || undefined) === (selectedSet?.trim() || undefined);

  return Boolean(prodMatches && colorMatches && sizeMatches && noteMatches && setMatches);
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);

  /**
   * Deduplicates and synchronizes cart items against authoritative product data.
   */
  const processAndSyncCart = useCallback(async (currentItems: CartItem[]): Promise<CartItem[]> => {
    if (!currentItems || currentItems.length === 0) return [];

    try {
      const identifiers = currentItems.map((item) => ({
        productId: item.product.id,
        slug: item.product.slug,
      }));

      const res = await syncCartProductsAction(identifiers);
      if (!res.success || !res.products) {
        return currentItems;
      }

      const freshProductMap = new Map<string, SyncedCartProduct>();
      for (const p of res.products) {
        if (p.id) freshProductMap.set(p.id.toLowerCase(), p);
        if (p.slug) freshProductMap.set(p.slug.toLowerCase(), p);
      }

      // Group and merge items by canonical key
      const mergedMap = new Map<string, CartItem>();

      for (const item of currentItems) {
        const prodLookup =
          (item.product.slug && freshProductMap.get(item.product.slug.toLowerCase())) ||
          (item.product.id && freshProductMap.get(item.product.id.toLowerCase())) ||
          null;

        let updatedProduct = { ...item.product };
        let updatedColor = { ...item.selectedColor };

        if (prodLookup) {
          // Authoritatively update product pricing, discount, and stock
          updatedProduct = {
            ...updatedProduct,
            id: prodLookup.id,
            slug: prodLookup.slug,
            name: prodLookup.name,
            price: prodLookup.price,
            originalPrice: prodLookup.originalPrice,
            discount: prodLookup.discount,
            discountType: (prodLookup.discountType as any) || 'percent',
            discountEnabled: prodLookup.discountEnabled !== false,
            inStock: prodLookup.inStock,
            stockQty: prodLookup.stockQty,
            hasCustomNote: Boolean(prodLookup.hasCustomNote),
            customNotePrompt: prodLookup.customNotePrompt ?? null,
            category: (prodLookup.category as any) || updatedProduct.category,
            featuredImage: prodLookup.featuredImage || updatedProduct.featuredImage,
            colorways: prodLookup.colorways.length > 0 ? (prodLookup.colorways as any) : updatedProduct.colorways,
          };

          // Synchronize selected colorway
          const matchingCw = prodLookup.colorways.find(
            (c) =>
              (c.colorId && (item.selectedColor as any).colorId && c.colorId.toLowerCase() === (item.selectedColor as any).colorId.toLowerCase()) ||
              (c.name && item.selectedColor.name && c.name.toLowerCase() === item.selectedColor.name.toLowerCase()) ||
              (c.id && item.selectedColor.id && c.id.toLowerCase() === item.selectedColor.id.toLowerCase())
          );

          if (matchingCw) {
            updatedColor = {
              ...updatedColor,
              id: matchingCw.id,
              name: matchingCw.name || updatedColor.name,
              hex: matchingCw.hex || updatedColor.hex,
              inStock: matchingCw.inStock && prodLookup.inStock,
              image: matchingCw.image || updatedColor.image,
              ...((matchingCw.colorId || (updatedColor as any).colorId) ? { colorId: matchingCw.colorId || (updatedColor as any).colorId } : {}),
            };
          } else if (!prodLookup.inStock) {
            updatedColor = { ...updatedColor, inStock: false };
          }
        }

        let effectiveProduct = updatedProduct;
        if (item.selectedSet && Array.isArray((updatedProduct as any).setTiers)) {
          const matchingTier = (updatedProduct as any).setTiers.find(
            (t: any) => t.name === item.selectedSet || t.id === item.selectedSet
          );
          if (matchingTier && matchingTier.price) {
            effectiveProduct = {
              ...updatedProduct,
              price: matchingTier.price,
              originalPrice: matchingTier.originalPrice || updatedProduct.originalPrice,
            };
          }
        }

        const canonicalKey = getCartItemKey(
          effectiveProduct,
          updatedColor,
          item.selectedSize,
          item.customNote,
          item.selectedSet
        );

        if (mergedMap.has(canonicalKey)) {
          const existing = mergedMap.get(canonicalKey)!;
          existing.quantity += item.quantity;
          // Ensure product details reflect the freshest data
          existing.product = effectiveProduct;
          existing.selectedColor = updatedColor;
          existing.selectedSet = item.selectedSet;
        } else {
          mergedMap.set(canonicalKey, {
            product: effectiveProduct,
            selectedColor: updatedColor,
            selectedSize: item.selectedSize,
            selectedSet: item.selectedSet,
            quantity: item.quantity,
            customNote: item.customNote,
          });
        }
      }

      return Array.from(mergedMap.values());
    } catch (err) {
      console.warn('[CartContext] Failed to sync cart products:', err);
      return currentItems;
    }
  }, []);

  /**
   * Public refresh function to force re-sync with server
   */
  const refreshCart = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;
    setIsSyncing(true);
    try {
      setItems((prev) => {
        if (prev.length === 0) return prev;
        processAndSyncCart(prev).then((synced) => {
          setItems(synced);
          try {
            localStorage.setItem('adorous_cart', JSON.stringify(synced));
          } catch {}
        });
        return prev;
      });
    } finally {
      setIsSyncing(false);
      isSyncingRef.current = false;
    }
  }, [processAndSyncCart]);

  // Initial load from localStorage & automatic background sync
  useEffect(() => {
    try {
      const saved = localStorage.getItem('adorous_cart');
      if (saved) {
        const sanitized = sanitizeCartItems(JSON.parse(saved));
        if (sanitized.length > 0) {
          setItems(sanitized);
          // Immediately perform authoritative background sync
          processAndSyncCart(sanitized).then((synced) => {
            const cleanSynced = sanitizeCartItems(synced);
            setItems(cleanSynced);
            try {
              localStorage.setItem('adorous_cart', JSON.stringify(cleanSynced));
            } catch {}
          });
        } else {
          localStorage.removeItem('adorous_cart');
        }
      }
    } catch (e) {
      console.error('Failed to load cart', e);
      try {
        localStorage.removeItem('adorous_cart');
      } catch {}
    }
    setIsLoaded(true);
  }, [processAndSyncCart]);

  // Save changes to localStorage whenever items state updates
  useEffect(() => {
    if (isLoaded) {
      try {
        localStorage.setItem('adorous_cart', JSON.stringify(items));
      } catch (e) {
        console.error('Failed to save cart', e);
      }
    }
  }, [items, isLoaded]);

  const openCart = () => {
    setIsOpen(true);
    refreshCart();
  };

  const closeCart = () => setIsOpen(false);

  const addItem = (
    product: Product,
    selectedColor: Colorway,
    selectedSize?: string,
    quantity: number = 1,
    customNote?: string,
    selectedSet?: string
  ) => {
    // Guard: block add if product or variant is explicitly out of stock
    if (product.inStock === false || (product as any).stockQty === 0 || selectedColor.inStock === false) return;

    const trimmedNote = customNote?.trim() || undefined;
    const targetKey = getCartItemKey(product, selectedColor, selectedSize, trimmedNote, selectedSet);

    setItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) => getCartItemKey(item.product, item.selectedColor, item.selectedSize, item.customNote, item.selectedSet) === targetKey
      );

      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          product, // refresh product to latest snapshot
          selectedColor, // refresh colorway to latest snapshot
          selectedSet,
          quantity: updated[existingIndex].quantity + quantity,
        };
        return updated;
      } else {
        return [...prev, { product, selectedColor, selectedSize, selectedSet, quantity, customNote: trimmedNote }];
      }
    });

    trackFbEvent('AddToCart', {
      content_name: product.name,
      content_category: product.categoryLabel || product.category,
      content_ids: [product.id],
      contents: [{ id: product.id, quantity, item_price: product.price }],
      content_type: 'product',
      num_items: quantity,
      value: product.price * quantity,
      currency: 'BDT',
    });

    trackAddToCart({
      id: product.id,
      name: product.name,
      category: product.categoryLabel || product.category,
      price: product.price,
      quantity,
    });

    setIsOpen(true);
  };

  const addMultipleItems = (
    itemsToAdd: { product: Product; selectedColor: Colorway; selectedSize?: string; quantity: number; customNote?: string; selectedSet?: string }[],
    openDrawer: boolean = true
  ) => {
    const validItems = itemsToAdd.filter(
      (entry) =>
        entry.quantity > 0 &&
        entry.product.inStock !== false &&
        (entry.product as any).stockQty !== 0 &&
        entry.selectedColor?.inStock !== false
    );

    if (validItems.length === 0) return;

    setItems((prev) => {
      const updated = [...prev];
      for (const entry of validItems) {
        const trimmedNote = entry.customNote?.trim() || undefined;
        const targetKey = getCartItemKey(entry.product, entry.selectedColor, entry.selectedSize, trimmedNote, entry.selectedSet);
        const existingIndex = updated.findIndex(
          (item) => getCartItemKey(item.product, item.selectedColor, item.selectedSize, item.customNote, item.selectedSet) === targetKey
        );

        if (existingIndex > -1) {
          updated[existingIndex] = {
            ...updated[existingIndex],
            product: entry.product,
            selectedColor: entry.selectedColor,
            selectedSet: entry.selectedSet,
            quantity: updated[existingIndex].quantity + entry.quantity,
          };
        } else {
          updated.push({
            product: entry.product,
            selectedColor: entry.selectedColor,
            selectedSize: entry.selectedSize,
            selectedSet: entry.selectedSet,
            quantity: entry.quantity,
            customNote: trimmedNote,
          });
        }
      }
      return updated;
    });

    const totalQty = validItems.reduce((sum, e) => sum + e.quantity, 0);
    const totalVal = validItems.reduce((sum, e) => sum + e.product.price * e.quantity, 0);
    trackFbEvent('AddToCart', {
      content_name: validItems[0].product.name,
      content_category: validItems[0].product.categoryLabel || validItems[0].product.category,
      content_ids: Array.from(new Set(validItems.map((e) => e.product.id))),
      contents: validItems.map((e) => ({
        id: e.product.id,
        quantity: e.quantity,
        item_price: e.product.price,
      })),
      content_type: 'product',
      num_items: totalQty,
      value: totalVal,
      currency: 'BDT',
    });

    if (openDrawer) {
      setIsOpen(true);
    }
  };

  const addToCart = (product: Product, selectedColor?: Colorway, selectedSize?: string, quantity: number = 1, customNote?: string, selectedSet?: string) => {
    const color = selectedColor || product.colorways?.[0] || DEFAULT_COLORWAY;
    addItem(product, color, selectedSize, quantity, customNote, selectedSet);
  };

  const removeItem = (productId: string, colorId: string, size?: string, customNote?: string, selectedSet?: string) => {
    setItems((prev) =>
      prev.filter((item) => !matchesCartItem(item, productId, colorId, size, customNote, selectedSet))
    );
  };

  const updateQuantity = (productId: string, colorId: string, quantity: number, size?: string, customNote?: string, selectedSet?: string) => {
    if (quantity <= 0) {
      removeItem(productId, colorId, size, customNote, selectedSet);
      return;
    }
    setItems((prev) =>
      prev.map((item) => {
        if (matchesCartItem(item, productId, colorId, size, customNote, selectedSet)) {
          return { ...item, quantity };
        }
        return item;
      })
    );
  };

  const updateItemColor = (
    productId: string,
    oldColorId: string,
    newColor: Colorway,
    size?: string,
    customNote?: string,
    selectedSet?: string
  ) => {
    setItems((prev) => {
      const targetIndex = prev.findIndex((item) =>
        matchesCartItem(item, productId, oldColorId, size, customNote, selectedSet)
      );
      if (targetIndex === -1) return prev;

      const itemToUpdate = prev[targetIndex];
      const targetNewKey = getCartItemKey(itemToUpdate.product, newColor, size, itemToUpdate.customNote, selectedSet);

      const existingNewColorIndex = prev.findIndex(
        (item, idx) =>
          idx !== targetIndex &&
          getCartItemKey(item.product, item.selectedColor, item.selectedSize, item.customNote, item.selectedSet) === targetNewKey
      );

      if (existingNewColorIndex > -1) {
        // Merge quantities and remove the old item
        const updated = [...prev];
        updated[existingNewColorIndex] = {
          ...updated[existingNewColorIndex],
          quantity: updated[existingNewColorIndex].quantity + itemToUpdate.quantity,
        };
        updated.splice(targetIndex, 1);
        return updated;
      } else {
        // Update selectedColor
        const updated = [...prev];
        updated[targetIndex] = {
          ...itemToUpdate,
          selectedColor: newColor,
        };
        return updated;
      }
    });
  };

  const updateItemNote = (
    productId: string,
    colorId: string,
    newNote: string,
    size?: string,
    oldCustomNote?: string,
    selectedSet?: string
  ) => {
    const cleanNewNote = sanitizeCustomNoteValue(newNote);

    setItems((prev) => {
      const targetIndex = prev.findIndex((item) =>
        matchesCartItem(item, productId, colorId, size, oldCustomNote ?? '', selectedSet ?? '')
      );
      if (targetIndex === -1) return prev;

      const itemToUpdate = prev[targetIndex];
      const targetNewKey = getCartItemKey(
        itemToUpdate.product,
        itemToUpdate.selectedColor,
        itemToUpdate.selectedSize,
        cleanNewNote,
        itemToUpdate.selectedSet
      );

      const existingMatchIndex = prev.findIndex(
        (item, idx) =>
          idx !== targetIndex &&
          getCartItemKey(
            item.product,
            item.selectedColor,
            item.selectedSize,
            item.customNote,
            item.selectedSet
          ) === targetNewKey
      );

      if (existingMatchIndex > -1) {
        const updated = [...prev];
        updated[existingMatchIndex] = {
          ...updated[existingMatchIndex],
          quantity: updated[existingMatchIndex].quantity + itemToUpdate.quantity,
        };
        updated.splice(targetIndex, 1);
        return updated;
      }

      const updated = [...prev];
      updated[targetIndex] = {
        ...itemToUpdate,
        customNote: cleanNewNote,
      };
      return updated;
    });
  };

  const clearCart = () => setItems([]);

  const totalItems = items.reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0);
  const subtotal = items.reduce((sum, item) => sum + (Number(item?.product?.price) || 0) * (Number(item?.quantity) || 0), 0);
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const hasOutOfStockItems = items.some((item) => item?.product && isColorwayOutOfStock(item.product, item.selectedColor));

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        openCart,
        closeCart,
        addItem,
        addMultipleItems,
        addToCart,
        removeItem,
        updateQuantity,
        updateItemColor,
        updateItemNote,
        clearCart,
        refreshCart,
        isSyncing,
        hasOutOfStockItems,
        totalItems,
        subtotal,
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
        remainingForFreeShipping,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
