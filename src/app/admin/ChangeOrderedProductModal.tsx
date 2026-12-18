'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import { Product, Colorway } from '@/types';
import { AdminOrder, AdminOrderItem, useOrders } from '@/context/OrdersContext';
import { UpdateOrderItemProductResult } from '@/app/actions/orderActions';
import { formatPrice } from '@/lib/formatPrice';
import { getDistrictDeliveryFee } from '@/data/districts';
import {
  Search,
  X,
  Check,
  Loader2,
  ArrowRight,
  Package,
  Truck,
  AlertCircle,
  RefreshCw,
  Tag,
  Plus,
  Minus,
} from 'lucide-react';

interface ChangeOrderedProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: AdminOrder;
  targetItem: AdminOrderItem;
  targetIndex: number;
  availableProducts: Product[];
  onSuccess?: (res: UpdateOrderItemProductResult) => void;
}

export default function ChangeOrderedProductModal({
  isOpen,
  onClose,
  order,
  targetItem,
  targetIndex,
  availableProducts,
  onSuccess,
}: ChangeOrderedProductModalProps) {
  const { updateOrderItemProduct } = useOrders();

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Selected replacement product state
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedColor, setSelectedColor] = useState<Colorway | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedSet, setSelectedSet] = useState<string>('');
  const [customNoteInput, setCustomNoteInput] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [shippingFee, setShippingFee] = useState<number>(0);
  const [customTotalInput, setCustomTotalInput] = useState<string>('');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize or reset when modal opens or target item changes
  useEffect(() => {
    if (!isOpen) return;

    setErrorMsg(null);
    setSearchQuery('');
    setSelectedCategory('all');
    setQuantity(targetItem.quantity || 1);
    setCustomNoteInput((targetItem as any).customNote || '');
    setShippingFee(order.shippingFee ?? 0);
    setCustomTotalInput('');

    // Try finding current product in available products list
    const currentProd = availableProducts.find(
      (p) =>
        p.id === targetItem.product.id ||
        p.name.toLowerCase().trim() === targetItem.product.name.toLowerCase().trim()
    );

    if (currentProd) {
      setSelectedProduct(currentProd);
      setUnitPrice(currentProd.price || targetItem.product.price);

      // Match colorway
      const matchedColor = currentProd.colorways?.find(
        (c) => c.name.toLowerCase() === targetItem.selectedColor.name.toLowerCase()
      );
      setSelectedColor(matchedColor || currentProd.colorways?.[0] || {
        id: 'default',
        name: targetItem.selectedColor.name,
        hex: targetItem.selectedColor.hex,
        inStock: true,
      });

      setSelectedSize(targetItem.selectedSize || currentProd.sizes?.[0] || '');
      setSelectedSet((targetItem as any).selectedSet || '');
    } else {
      // Fallback pseudo-product from targetItem
      setSelectedProduct({
        id: targetItem.product.id,
        slug: targetItem.product.slug || '',
        name: targetItem.product.name,
        category: (targetItem.product.category as any) || 'jewelry',
        categoryLabel: 'Current Ordered Item',
        tagline: '',
        price: targetItem.product.price,
        description: '',
        details: [],
        colorways: [
          {
            id: 'c-1',
            name: targetItem.selectedColor.name,
            hex: targetItem.selectedColor.hex,
            inStock: true,
          },
        ],
        featuredImage: targetItem.product.featuredImage,
        galleryImages: [targetItem.product.featuredImage],
        featuredRank: 1,
        seoKeywords: [],
        inStock: true,
        stockQty: null,
      });
      setUnitPrice(targetItem.product.price);
      setSelectedColor({
        id: 'c-1',
        name: targetItem.selectedColor.name,
        hex: targetItem.selectedColor.hex,
        inStock: true,
      });
      setSelectedSize(targetItem.selectedSize || '');
      setSelectedSet((targetItem as any).selectedSet || '');
    }
  }, [isOpen, targetItem, order, availableProducts]);

  // Categories list extracted from available products
  const categories = useMemo(() => {
    const set = new Set<string>();
    availableProducts.forEach((p) => {
      if (p.categoryLabel) set.add(p.categoryLabel);
      else if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [availableProducts]);

  // Filtered products list
  const filteredProducts = useMemo(() => {
    return availableProducts.filter((p) => {
      if (selectedCategory !== 'all') {
        const cat = p.categoryLabel || p.category;
        if (cat !== selectedCategory) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = p.name.toLowerCase().includes(q);
        const matchCat = (p.categoryLabel || p.category || '').toLowerCase().includes(q);
        const matchTag = (p.tagline || '').toLowerCase().includes(q);
        if (!matchName && !matchCat && !matchTag) return false;
      }
      return true;
    });
  }, [availableProducts, selectedCategory, searchQuery]);

  // Switch chosen product
  const handleSelectProduct = (p: Product) => {
    setSelectedProduct(p);
    let initialPrice = p.price;
    let initialSet = '';

    if (p.hasSetPricing && Array.isArray(p.setTiers) && p.setTiers.length > 0) {
      const defaultTier = p.setTiers.find((t) => t.isDefault) || p.setTiers[0];
      if (defaultTier) {
        initialSet = defaultTier.name;
        initialPrice = defaultTier.price;
      }
    }
    setSelectedSet(initialSet);
    setUnitPrice(initialPrice);
    // Pick first colorway or maintain current if matching name
    const matchCol = p.colorways?.find(
      (c) => c.name.toLowerCase() === selectedColor?.name.toLowerCase()
    );
    setSelectedColor(matchCol || p.colorways?.[0] || {
      id: 'default',
      name: 'Standard',
      hex: '#d4af37',
      inStock: true,
    });
    setSelectedSize(p.sizes?.[0] || '');
  };

  // Quantity helpers
  const handleStepQty = (delta: number) => {
    setQuantity((prev) => Math.max(1, prev + delta));
  };

  // Pricing calculations
  const districtFee = useMemo(() => {
    return getDistrictDeliveryFee(order.customer.district || '');
  }, [order.customer.district]);

  const targetItemId = targetItem.id || `item-${targetIndex}`;

  const otherItemsTotal = useMemo(() => {
    return order.items.reduce((sum, item, idx) => {
      const isTarget = item.id === targetItem.id || (!item.id && idx === targetIndex);
      if (isTarget) return sum;
      return sum + item.product.price * item.quantity;
    }, 0);
  }, [order.items, targetItem.id, targetIndex]);

  const newItemTotal = (unitPrice || 0) * quantity;
  const newSubtotal = otherItemsTotal + newItemTotal;

  // Proportional discount
  const voucherDiscount = useMemo(() => {
    if (order.subtotal > 0 && typeof order.discountAmount === 'number' && order.discountAmount > 0) {
      const ratio = order.discountAmount / order.subtotal;
      return Math.round(newSubtotal * ratio);
    }
    return 0;
  }, [order.subtotal, order.discountAmount, newSubtotal]);

  const autoGrandTotal = Math.max(
    0,
    Math.round(newSubtotal - voucherDiscount + shippingFee)
  );

  const finalGrandTotal = customTotalInput !== '' && !isNaN(Number(customTotalInput))
    ? Math.max(0, Number(customTotalInput))
    : autoGrandTotal;

  const oldItemTotal = targetItem.product.price * targetItem.quantity;
  const itemDiff = newItemTotal - oldItemTotal;

  const isOrderActive = order.status !== 'cancelled' && order.status !== 'returned';
  const isSameProduct = Boolean(
    selectedProduct &&
      (selectedProduct.id === targetItem.product.id ||
        (selectedProduct.slug && selectedProduct.slug === targetItem.product.slug))
  );
  const requiredStockUnits = isSameProduct
    ? Math.max(0, quantity - (targetItem.quantity || 1))
    : quantity;
  const hasInsufficientStock = Boolean(
    isOrderActive &&
      selectedProduct &&
      requiredStockUnits > 0 &&
      (selectedProduct.inStock === false ||
        (typeof selectedProduct.stockQty === 'number' &&
          selectedProduct.stockQty < requiredStockUnits))
  );

  // Save handler
  const handleConfirmSwap = async () => {
    if (!selectedProduct) {
      setErrorMsg('Please select a replacement product.');
      return;
    }
    if (!selectedColor) {
      setErrorMsg('Please choose a colorway.');
      return;
    }
    if (quantity < 1) {
      setErrorMsg('Quantity must be at least 1.');
      return;
    }
    if (hasInsufficientStock) {
      setErrorMsg(
        `Insufficient stock for "${selectedProduct.name}": ${Math.max(0, selectedProduct.stockQty ?? 0)} pcs available, ${requiredStockUnits} required.`
      );
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const res = await updateOrderItemProduct({
        orderId: order.orderId,
        itemId: targetItemId,
        newProduct: {
          id: selectedProduct.id,
          name: selectedProduct.name,
          category: selectedProduct.category,
          slug: selectedProduct.slug,
          price: unitPrice,
          featuredImage: selectedProduct.featuredImage,
        },
        newColor: {
          name: selectedColor.name,
          hex: selectedColor.hex,
        },
        newSize: selectedSize || undefined,
        newSet: selectedSet || undefined,
        newQuantity: quantity,
        customUnitPrice: unitPrice,
        customShippingFee: shippingFee,
        customGrandTotal: finalGrandTotal,
        customNote: customNoteInput.trim(),
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update order product.');
        setIsSaving(false);
        return;
      }

      if (onSuccess) onSuccess(res);
      onClose();
    } catch (err: any) {
      console.error('Error in handleConfirmSwap:', err);
      setErrorMsg(err?.message || 'Unexpected error occurred.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#141414] border border-gold/30 rounded-xs max-w-4xl w-full p-4 sm:p-6 space-y-5 shadow-2xl relative my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xs bg-gold/10 border border-gold/30 flex items-center justify-center">
              <RefreshCw className="w-4 h-4 text-gold" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg text-white font-bold tracking-tight flex items-center gap-2">
                <span>Change Ordered Product</span>
                <span className="text-xs font-mono text-gold-light bg-gold/15 px-2 py-0.5 rounded-xs border border-gold/30 font-bold">
                  {order.orderId}
                </span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Patron: <span className="text-white font-bold">{order.customer.fullName}</span> ({order.customer.phone})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-paper/40 hover:text-paper p-1 rounded-xs transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-950/60 border border-red-700/40 rounded-xs flex items-center space-x-2 text-xs text-red-300 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Scrollable Modal Content */}
        <div className="space-y-4 overflow-y-auto pr-1 flex-1">
          {/* Currently Ordered Item Banner */}
          <div className="bg-[#1B1B1B] border border-white/10 p-3 rounded-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="relative w-12 h-14 bg-stone rounded-xs overflow-hidden shrink-0 border border-white/10">
                {targetItem.product.featuredImage ? (
                  <Image
                    src={targetItem.product.featuredImage}
                    alt={targetItem.product.name}
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                ) : (
                  <Package className="w-5 h-5 text-paper/40 m-auto mt-4" />
                )}
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider block">
                  Current Ordered Item:
                </span>
                <p className="text-sm font-bold text-white line-clamp-1 tracking-tight">
                  {targetItem.product.name}
                </p>
                <div className="text-xs text-zinc-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/40"
                    style={{ backgroundColor: targetItem.selectedColor.hex }}
                  />
                  <span>{targetItem.selectedColor.name}</span>
                  {(targetItem as any).selectedSet && (
                    <span className="text-amber-300 font-semibold">· Set: {(targetItem as any).selectedSet}</span>
                  )}
                  {targetItem.selectedSize && <span>· Size {targetItem.selectedSize}</span>}
                  <span>· Qty: {targetItem.quantity}</span>
                  <span className="text-gold font-bold">· ৳{formatPrice(targetItem.product.price)} each</span>
                </div>
                {(targetItem as any).customNote && (
                  <div className="mt-1 text-[11px] text-amber-300 font-medium bg-amber-950/40 px-2 py-0.5 rounded border border-amber-500/30">
                    <span className="font-bold text-amber-400">Note:</span> "{(targetItem as any).customNote}"
                  </div>
                )}
              </div>
            </div>
            <div className="text-right sm:border-l sm:border-white/10 sm:pl-4 shrink-0">
              <span className="text-[11px] text-zinc-400 uppercase font-semibold block">Current Item Total</span>
              <span className="text-base font-extrabold text-white tabular-nums">
                ৳{formatPrice(oldItemTotal)}
              </span>
            </div>
          </div>

          {/* Replacement Product Selection Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold block">
                1. Select New Replacement Product:
              </label>
              <span className="text-[11px] text-paper/40">
                {filteredProducts.length} items available in catalogue
              </span>
            </div>

            {/* Search & Category Pills */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-paper/40 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search catalogue by product name, category, or keyword..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#1C1C1C] border border-white/15 focus:border-gold pl-9 pr-3 py-1.5 text-xs text-paper rounded-xs focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-2 text-paper/40 hover:text-paper text-xs"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Category pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] scrollbar-thin">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-2.5 py-0.5 rounded-xs shrink-0 transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-gold text-ink font-semibold'
                      : 'bg-[#1C1C1C] text-paper/60 hover:text-paper border border-white/5'
                  }`}
                >
                  All Pieces
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-0.5 rounded-xs shrink-0 transition-colors ${
                      selectedCategory === cat
                        ? 'bg-gold text-ink font-semibold'
                        : 'bg-[#1C1C1C] text-paper/60 hover:text-paper border border-white/5'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Products grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-1 bg-black/40 border border-white/10 rounded-xs">
              {filteredProducts.length === 0 ? (
                <div className="col-span-full py-8 text-center text-xs text-paper/40">
                  No products found matching &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const isChosen = selectedProduct?.id === p.id;
                  const isSoldOut =
                    p.inStock === false || (typeof p.stockQty === 'number' && p.stockQty <= 0);
                  const isLowStock =
                    !isSoldOut && typeof p.stockQty === 'number' && p.stockQty > 0 && p.stockQty <= 3;
                  const isTrackedInStock =
                    !isSoldOut && typeof p.stockQty === 'number' && p.stockQty > 3;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProduct(p)}
                      className={`text-left p-2 rounded-xs border transition-all flex items-center space-x-2.5 relative group ${
                        isChosen
                          ? 'bg-gold/15 border-gold shadow-xs'
                          : isSoldOut
                          ? 'bg-[#151515] border-rose-500/20 opacity-75 hover:border-rose-500/40'
                          : 'bg-[#181818] border-white/5 hover:border-gold/40 hover:bg-[#202020]'
                      }`}
                    >
                      <div className="relative w-10 h-12 bg-stone rounded-xs overflow-hidden shrink-0 border border-white/10">
                        {p.featuredImage ? (
                          <Image
                            src={p.featuredImage}
                            alt={p.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : (
                          <Package className="w-4 h-4 text-paper/40 m-auto mt-3" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-xs text-paper line-clamp-1 block group-hover:text-gold-light">
                          {p.name}
                        </span>
                        <div className="flex items-center justify-between text-[10px] mt-0.5">
                          <span className="text-paper/40 truncate max-w-[90px]">
                            {p.categoryLabel || p.category}
                          </span>
                          <span className="font-semibold text-gold tabular-nums">
                            ৳{formatPrice(p.price)}
                          </span>
                        </div>
                        <div className="mt-1">
                          {isSoldOut ? (
                            <span className="inline-block px-1.5 py-0.2 rounded-xs text-[9px] font-bold bg-rose-950/80 text-rose-300 border border-rose-500/40">
                              Sold Out (0)
                            </span>
                          ) : isLowStock ? (
                            <span className="inline-block px-1.5 py-0.2 rounded-xs text-[9px] font-bold bg-amber-950/80 text-amber-300 border border-amber-500/40 tabular-nums">
                              {p.stockQty} left
                            </span>
                          ) : isTrackedInStock ? (
                            <span className="inline-block px-1.5 py-0.2 rounded-xs text-[9px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 tabular-nums">
                              {p.stockQty} in stock
                            </span>
                          ) : (
                            <span className="inline-block px-1.5 py-0.2 rounded-xs text-[9px] font-medium bg-white/5 text-zinc-400 border border-white/10">
                              Unlimited
                            </span>
                          )}
                        </div>
                      </div>
                      {isChosen && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-gold text-ink flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Colorway & Variant Selection */}
          {selectedProduct && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#181818] p-3.5 rounded-xs border border-white/10">
              {/* Colorways */}
              <div className="space-y-2">
                <label className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold block">
                  2. Select Colorway:
                </label>
                <div className="flex flex-wrap gap-2">
                  {(selectedProduct.colorways || []).map((cw) => {
                    const isSelected = selectedColor?.name === cw.name;

                    return (
                      <button
                        key={cw.id || cw.name}
                        type="button"
                        onClick={() => setSelectedColor(cw)}
                        className={`px-2.5 py-1.5 rounded-xs border text-xs flex items-center space-x-2 transition-all ${
                          isSelected
                            ? 'bg-gold/20 border-gold text-paper font-semibold'
                            : 'bg-[#222222] border-white/10 text-paper/70 hover:text-paper hover:border-white/30'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-black/40 shrink-0"
                          style={{ backgroundColor: cw.hex }}
                        />
                        <span>{cw.name}</span>
                        {isSelected && <Check className="w-3 h-3 text-gold ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sizes (if available) & Quantity / Unit Price */}
              <div className="space-y-3">
                {/* Bangle Set Tier Selector */}
                {selectedProduct.hasSetPricing && Array.isArray(selectedProduct.setTiers) && selectedProduct.setTiers.length > 0 && (
                  <div className="space-y-1.5 p-2.5 rounded bg-gold/5 border border-gold/20">
                    <label className="text-[11px] uppercase tracking-wider text-gold font-bold flex items-center justify-between">
                      <span>Bangle Set Tier:</span>
                      {selectedSet && <span className="text-paper/70 font-normal">Active: {selectedSet}</span>}
                    </label>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {selectedProduct.setTiers.map((tier) => (
                        <button
                          key={tier.name}
                          type="button"
                          onClick={() => {
                            setSelectedSet(tier.name);
                            setUnitPrice(tier.price);
                          }}
                          className={`px-2.5 py-1 text-xs rounded-xs border transition-colors flex items-center gap-1.5 ${
                            selectedSet === tier.name
                              ? 'bg-gold text-ink font-bold border-gold shadow-sm'
                              : 'bg-[#222] border-white/10 text-paper/70 hover:text-paper hover:border-white/30'
                          }`}
                        >
                          <span>{tier.name}</span>
                          <span className={selectedSet === tier.name ? 'text-ink/80' : 'text-gold'}>৳{formatPrice(tier.price)}</span>
                          {tier.badge && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-semibold uppercase">
                              {tier.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedProduct.sizes && selectedProduct.sizes.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold block">
                      Size Variant:
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProduct.sizes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedSize(s)}
                          className={`px-2.5 py-1 text-xs rounded-xs border transition-colors ${
                            selectedSize === s
                              ? 'bg-gold text-ink font-bold border-gold'
                              : 'bg-[#222] border-white/10 text-paper/70 hover:text-paper'
                          }`}
                        >
                          Size {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  {/* Quantity Stepper */}
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold block mb-1">
                      Quantity:
                    </label>
                    <div className="flex items-center border border-white/20 rounded-xs bg-[#222] h-8 w-full max-w-[130px]">
                      <button
                        type="button"
                        onClick={() => handleStepQty(-1)}
                        disabled={quantity <= 1}
                        className="px-2.5 h-full text-paper hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full text-center bg-transparent text-paper font-bold text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleStepQty(1)}
                        className="px-2.5 h-full text-paper hover:bg-white/10 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Unit Price Customizer */}
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold block mb-1">
                      Unit Price (৳):
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full h-8 px-2.5 bg-[#222] border border-white/20 rounded-xs text-xs font-semibold text-gold-light focus:outline-none focus:border-gold"
                    />
                  </div>
                </div>

                {/* Custom Instructions / Customer Note */}
                <div className="pt-1">
                  <label className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold block mb-1">
                    Custom Instructions / Customer Note:
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={customNoteInput}
                    onChange={(e) => setCustomNoteInput(e.target.value.slice(0, 300))}
                    placeholder="Optional customer note, sizing, or personalization instructions..."
                    className="w-full px-2.5 py-1.5 bg-[#222] border border-white/20 rounded-xs text-xs text-paper placeholder:text-paper/35 focus:outline-none focus:border-gold resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Insufficient Stock Warning */}
          {hasInsufficientStock && selectedProduct && (
            <div className="p-3 bg-rose-950/60 border border-rose-500/50 rounded-xs flex items-start space-x-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold text-rose-300">Insufficient inventory:</span>{' '}
                <span>
                  &ldquo;{selectedProduct.name}&rdquo; has{' '}
                  <strong>{Math.max(0, selectedProduct.stockQty ?? 0)}</strong> unit
                  {(selectedProduct.stockQty ?? 0) === 1 ? '' : 's'} available, but this{' '}
                  {isSameProduct ? 'quantity increase' : 'swap'} requires{' '}
                  <strong>{requiredStockUnits}</strong>. Restock in Inventory or choose another product.
                </span>
              </div>
            </div>
          )}

          {/* Delivery & Financials Breakdown */}
          <div className="bg-[#181818] p-3.5 rounded-xs border border-white/10 space-y-3">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[11px] uppercase tracking-wider text-paper/70 font-semibold flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-paper/40" />
                <span>Delivery Charge ({order.customer.district || 'Standard'}):</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShippingFee(0)}
                  className={`px-2 py-0.5 text-[10px] rounded-xs font-medium transition-colors ${
                    shippingFee === 0
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                      : 'bg-white/5 text-paper/50 hover:text-paper'
                  }`}
                >
                  Free (৳0)
                </button>
                <button
                  type="button"
                  onClick={() => setShippingFee(80)}
                  className={`px-2 py-0.5 text-[10px] rounded-xs font-medium transition-colors ${
                    shippingFee === 80
                      ? 'bg-gold/20 text-gold border border-gold/40'
                      : 'bg-white/5 text-paper/50 hover:text-paper'
                  }`}
                >
                  Dhaka (৳80)
                </button>
                <button
                  type="button"
                  onClick={() => setShippingFee(130)}
                  className={`px-2 py-0.5 text-[10px] rounded-xs font-medium transition-colors ${
                    shippingFee === 130
                      ? 'bg-gold/20 text-gold border border-gold/40'
                      : 'bg-white/5 text-paper/50 hover:text-paper'
                  }`}
                >
                  Outside (৳130)
                </button>
                {districtFee > 0 && districtFee !== 80 && districtFee !== 130 && (
                  <button
                    type="button"
                    onClick={() => setShippingFee(districtFee)}
                    className={`px-2 py-0.5 text-[10px] rounded-xs font-medium transition-colors ${
                      shippingFee === districtFee
                        ? 'bg-gold/20 text-gold border border-gold/40'
                        : 'bg-white/5 text-paper/50 hover:text-paper'
                    }`}
                  >
                    District (৳{districtFee})
                  </button>
                )}
              </div>
            </div>

            {/* Live Financial Totals Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
              <div className="space-y-1 text-paper/70">
                <div className="flex justify-between">
                  <span>Previous Item Total:</span>
                  <span className="tabular-nums">৳{formatPrice(oldItemTotal)}</span>
                </div>
                <div className="flex justify-between font-medium text-paper">
                  <span>New Item Total ({quantity} × ৳{formatPrice(unitPrice)}):</span>
                  <span className="text-gold-light tabular-nums font-semibold">
                    ৳{formatPrice(newItemTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span>Item Cost Difference:</span>
                  <span className={`tabular-nums font-medium ${itemDiff > 0 ? 'text-amber-400' : itemDiff < 0 ? 'text-emerald-400' : 'text-paper/50'}`}>
                    {itemDiff > 0 ? `+৳${formatPrice(itemDiff)}` : itemDiff < 0 ? `-৳${formatPrice(Math.abs(itemDiff))}` : '৳0 (Same)'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 sm:border-l sm:border-white/10 sm:pl-3">
                <div className="flex justify-between text-paper/70">
                  <span>New Subtotal:</span>
                  <span className="tabular-nums font-medium text-paper">৳{formatPrice(newSubtotal)}</span>
                </div>
                {voucherDiscount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Voucher ({order.couponCode || 'PROMO'}):</span>
                    <span className="tabular-nums">-৳{formatPrice(voucherDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-paper/70">
                  <span>Delivery Charge:</span>
                  <span className="tabular-nums">৳{formatPrice(shippingFee)}</span>
                </div>
                <div className="flex justify-between items-center text-gold pt-2 border-t border-gold/30">
                  <span className="font-bold text-xs uppercase tracking-wider">
                    New Total COD Collection:
                  </span>
                  <span className="font-extrabold text-base sm:text-lg tabular-nums">
                    ৳{formatPrice(finalGrandTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-white/10 pt-3.5 shrink-0">
          <div className="text-[11px] text-paper/50">
            <span>Updates database & recalculates WhatsApp verification text automatically.</span>
          </div>
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-3.5 py-1.5 text-xs text-paper/60 hover:text-paper rounded-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSwap}
              disabled={isSaving || !selectedProduct || hasInsufficientStock}
              className="px-4 py-1.5 bg-gold hover:bg-gold-light text-ink font-semibold text-xs rounded-xs uppercase tracking-wider flex items-center space-x-1.5 shadow-sm transition-all disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Confirm & Swap Product</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
