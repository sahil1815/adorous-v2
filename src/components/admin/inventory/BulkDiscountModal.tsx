'use client';

import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import Image from 'next/image';
import {
  X,
  Percent,
  PauseCircle,
  PlayCircle,
  Trash2,
  Search,
  Loader2,
  Sparkles,
  Check,
  AlertTriangle,
  SlidersHorizontal,
  ListChecks,
} from 'lucide-react';
import { Product } from '@/types';
import { CATEGORIES } from '@/data/catalogue';
import { formatPrice } from '@/lib/formatPrice';
import {
  calculateSellingPrice,
  getProductDiscountStats,
  matchesDiscountRule,
  DiscountRuleOperator,
} from '@/lib/pricing';
import {
  bulkUpdateProductDiscountsAction,
  DiscountUpdateSummary,
} from '@/app/actions/productActions';

type BulkActionType = 'pause' | 'resume' | 'clear';
type SelectionMode = 'rule' | 'manual';

interface BulkDiscountModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onApplied: (
    updatedCount: number,
    updatedProducts: DiscountUpdateSummary[],
    action: BulkActionType
  ) => void;
}

const RULE_PRESETS: Array<{
  label: string;
  operator: DiscountRuleOperator;
  threshold: number;
}> = [
  { label: 'Below 20% (< 20%)', operator: 'lt', threshold: 20 },
  { label: 'Up to 20% (≤ 20%)', operator: 'lte', threshold: 20 },
  { label: 'More than 20% (> 20%)', operator: 'gt', threshold: 20 },
  { label: '20% or more (≥ 20%)', operator: 'gte', threshold: 20 },
  { label: 'All Discounted', operator: 'all', threshold: 0 },
];

export default function BulkDiscountModal({
  isOpen,
  onClose,
  products,
  onApplied,
}: BulkDiscountModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [action, setAction] = useState<BulkActionType>('pause');
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('rule');
  const [operator, setOperator] = useState<DiscountRuleOperator>('lt');
  const [thresholdPercent, setThresholdPercent] = useState<number>(20);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [manualSearch, setManualSearch] = useState<string>('');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [manualSelectedIds, setManualSelectedIds] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync native <dialog> showModal / close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Native close event (Esc key, closedby="any" backdrop click)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      if (isOpen && !isSubmitting) {
        setErrorMsg(null);
        setExcludedIds(new Set());
        onClose();
      }
    };

    const handleCancel = (e: Event) => {
      if (isSubmitting) {
        e.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback light-dismiss for browsers without dialog.closedBy (e.g. Safari)
    let cleanupLightDismiss: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e) && !isSubmitting) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupLightDismiss = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      if (cleanupLightDismiss) cleanupLightDismiss();
    };
  }, [isOpen, isSubmitting, onClose]);

  const changeAction = (next: BulkActionType) => {
    setAction(next);
    setExcludedIds(new Set());
    setErrorMsg(null);
  };

  const changeSelectionMode = (next: SelectionMode) => {
    setSelectionMode(next);
    setExcludedIds(new Set());
  };

  const changeOperator = (next: DiscountRuleOperator) => {
    setOperator(next);
    setExcludedIds(new Set());
  };

  const changeThreshold = (next: number) => {
    setThresholdPercent(next);
    setExcludedIds(new Set());
  };

  const changeCategory = (next: string) => {
    setCategoryFilter(next);
    setExcludedIds(new Set());
  };

  // Enrich products with normalized discount stats
  const enrichedProducts = useMemo(() => {
    return products.map((product) => {
      const stats = getProductDiscountStats(product);
      return { product, stats };
    });
  }, [products]);

  // Summary counts for action cards
  const activeCount = useMemo(
    () =>
      enrichedProducts.filter(
        ({ stats }) => stats.hasConfiguredDiscount && stats.discountEnabled
      ).length,
    [enrichedProducts]
  );
  const pausedCount = useMemo(
    () =>
      enrichedProducts.filter(
        ({ stats }) => stats.hasConfiguredDiscount && !stats.discountEnabled
      ).length,
    [enrichedProducts]
  );

  // Eligible products based on action & category/search
  const candidateRows = useMemo(() => {
    const query = manualSearch.trim().toLowerCase();

    return enrichedProducts.filter(({ product, stats }) => {
      if (categoryFilter !== 'all' && product.category !== categoryFilter) {
        return false;
      }

      if (action === 'pause') {
        if (!stats.hasConfiguredDiscount || !stats.discountEnabled) return false;
      } else if (action === 'resume') {
        if (!stats.hasConfiguredDiscount || stats.discountEnabled) return false;
      } else if (action === 'clear') {
        if (!stats.hasConfiguredDiscount) return false;
      }

      if (selectionMode === 'rule') {
        return matchesDiscountRule(
          stats.effectiveDiscountPercent,
          stats.hasConfiguredDiscount,
          operator,
          Number(thresholdPercent) || 0
        );
      }

      if (query) {
        return (
          product.name.toLowerCase().includes(query) ||
          product.slug.toLowerCase().includes(query) ||
          product.categoryLabel.toLowerCase().includes(query)
        );
      }

      return true;
    });
  }, [
    enrichedProducts,
    categoryFilter,
    action,
    selectionMode,
    operator,
    thresholdPercent,
    manualSearch,
  ]);

  // Effective selected IDs ready to apply
  const selectedIds = useMemo(() => {
    if (selectionMode === 'rule') {
      return candidateRows
        .map(({ product }) => product.id)
        .filter((id) => !excludedIds.has(id));
    }
    const candidateIdSet = new Set(candidateRows.map(({ product }) => product.id));
    return Array.from(manualSelectedIds).filter((id) => candidateIdSet.has(id));
  }, [selectionMode, candidateRows, excludedIds, manualSelectedIds]);

  const toggleRowCheck = (id: string) => {
    if (selectionMode === 'rule') {
      setExcludedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    } else {
      setManualSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    }
  };

  const handleSelectAllVisible = () => {
    if (selectionMode === 'rule') {
      setExcludedIds(new Set());
    } else {
      setManualSelectedIds((prev) => {
        const next = new Set(prev);
        candidateRows.forEach(({ product }) => next.add(product.id));
        return next;
      });
    }
  };

  const handleDeselectAllVisible = () => {
    if (selectionMode === 'rule') {
      setExcludedIds(new Set(candidateRows.map(({ product }) => product.id)));
    } else {
      setManualSelectedIds((prev) => {
        const next = new Set(prev);
        candidateRows.forEach(({ product }) => next.delete(product.id));
        return next;
      });
    }
  };

  const handleApply = async () => {
    if (selectedIds.length === 0) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await bulkUpdateProductDiscountsAction({
        action,
        productIds: selectedIds,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update product discounts.');
        setIsSubmitting(false);
        return;
      }

      onApplied(res.updatedCount || 0, res.updatedProducts || [], action);
      setIsSubmitting(false);
      setExcludedIds(new Set());
      setErrorMsg(null);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unexpected error applying bulk discount update.'
      );
      setIsSubmitting(false);
    }
  };

  const actionButtonLabel =
    action === 'pause'
      ? `Turn Off Discounts (${selectedIds.length})`
      : action === 'resume'
      ? `Turn On Discounts (${selectedIds.length})`
      : `Clear Discounts to 0% (${selectedIds.length})`;

  const dialogClosedByProps = {
    closedby: 'any',
  } as unknown as React.DialogHTMLAttributes<HTMLDialogElement>;

  return (
    <dialog
      ref={dialogRef}
      {...dialogClosedByProps}
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-4xl max-h-[90vh] bg-[#141414] text-paper border border-white/15 rounded-xs shadow-2xl p-0 backdrop:bg-black/80 backdrop:backdrop-blur-xs overflow-hidden open:flex open:flex-col"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 px-5 py-4 bg-[#171717] border-b border-white/10 shrink-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xs bg-gold/15 border border-gold/40 flex items-center justify-center text-gold shrink-0">
              <Percent className="w-4 h-4" />
            </div>
            <h1 id={titleId} className="text-lg font-extrabold text-white tracking-tight">
              Bulk Discount &amp; Offer Control
            </h1>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Turn product discounts off or back on in bulk by percentage threshold or manual selection. Pausing keeps your saved discount values safe for 1-click restoration.
          </p>
        </div>

        <button
          type="button"
          onClick={() => !isSubmitting && onClose()}
          disabled={isSubmitting}
          className="text-zinc-400 hover:text-white p-1.5 rounded-xs hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {errorMsg && (
          <div className="p-3 bg-rose-950/60 border border-rose-500/40 rounded-xs text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 1: Action Choice */}
        <div className="space-y-2">
          <span className="text-[10px] uppercase tracking-widest font-bold text-paper/60 block">
            1. Choose Operation
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => changeAction('pause')}
              className={`p-3 rounded-xs border text-left transition-all cursor-pointer ${
                action === 'pause'
                  ? 'bg-amber-950/35 border-amber-500/70 shadow-sm'
                  : 'bg-[#1A1A1A] border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Turn Off (Pause)</span>
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-xs bg-emerald-950/60 text-emerald-300 border border-emerald-700/40">
                  {activeCount} active
                </span>
              </div>
              <p className="text-[11px] text-paper/60 leading-snug">
                Storefront shows 0% off (full regular price). Saved %/৳ stays remembered.
              </p>
            </button>

            <button
              type="button"
              onClick={() => changeAction('resume')}
              className={`p-3 rounded-xs border text-left transition-all cursor-pointer ${
                action === 'resume'
                  ? 'bg-emerald-950/35 border-emerald-500/70 shadow-sm'
                  : 'bg-[#1A1A1A] border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Turn On (Resume)</span>
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-xs bg-amber-950/60 text-amber-300 border border-amber-700/40">
                  {pausedCount} paused
                </span>
              </div>
              <p className="text-[11px] text-paper/60 leading-snug">
                Restore paused product discounts back to their saved discounted selling prices.
              </p>
            </button>

            <button
              type="button"
              onClick={() => changeAction('clear')}
              className={`p-3 rounded-xs border text-left transition-all cursor-pointer ${
                action === 'clear'
                  ? 'bg-rose-950/35 border-rose-500/70 shadow-sm'
                  : 'bg-[#1A1A1A] border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>Reset to 0%</span>
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-xs bg-white/5 text-paper/50 border border-white/10">
                  Permanent
                </span>
              </div>
              <p className="text-[11px] text-paper/60 leading-snug">
                Removes saved discount numbers completely and sets full price.
              </p>
            </button>
          </div>
        </div>

        {/* Step 2: Mode Tabs & Rule / Manual Controls */}
        <div className="bg-[#1A1A1A] border border-white/10 rounded-xs p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
            <span className="text-[10px] uppercase tracking-widest font-bold text-paper/60">
              2. Select Target Products
            </span>
            <div className="inline-flex bg-[#121212] border border-white/10 rounded-xs p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => changeSelectionMode('rule')}
                className={`px-3 py-1 rounded-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectionMode === 'rule'
                    ? 'bg-gold text-ink font-semibold'
                    : 'text-paper/60 hover:text-paper'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>By Discount Rule (%)</span>
              </button>
              <button
                type="button"
                onClick={() => changeSelectionMode('manual')}
                className={`px-3 py-1 rounded-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectionMode === 'manual'
                    ? 'bg-gold text-ink font-semibold'
                    : 'text-paper/60 hover:text-paper'
                }`}
              >
                <ListChecks className="w-3 h-3" />
                <span>Manual Selection</span>
              </button>
            </div>
          </div>

          {selectionMode === 'rule' ? (
            <div className="space-y-3">
              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-paper/50 uppercase tracking-wider mr-1">
                  Quick Rules:
                </span>
                {RULE_PRESETS.map((preset) => {
                  const isActivePreset =
                    operator === preset.operator &&
                    (preset.operator === 'all' || thresholdPercent === preset.threshold);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        changeOperator(preset.operator);
                        if (preset.operator !== 'all') {
                          changeThreshold(preset.threshold);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-xs text-[11px] border transition-colors cursor-pointer ${
                        isActivePreset
                          ? 'bg-gold/20 border-gold text-gold font-semibold'
                          : 'bg-[#141414] border-white/10 text-paper/70 hover:text-paper hover:border-white/25'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Custom Rule Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-paper/60 font-semibold mb-1">
                    Condition
                  </label>
                  <select
                    value={operator}
                    onChange={(e) => changeOperator(e.target.value as DiscountRuleOperator)}
                    className="w-full bg-[#121212] border border-white/15 focus:border-gold px-3 py-2 rounded-xs text-xs text-paper focus:outline-none"
                  >
                    <option value="lt">Discount is below (&lt;)</option>
                    <option value="lte">Discount is below or equal (≤)</option>
                    <option value="gt">Discount is more than (&gt;)</option>
                    <option value="gte">Discount is at least (≥)</option>
                    <option value="eq">Discount equals (=)</option>
                    <option value="all">All products with a discount</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-paper/60 font-semibold mb-1">
                    Percentage Threshold (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      max="100"
                      step="1"
                      disabled={operator === 'all'}
                      value={operator === 'all' ? '' : thresholdPercent}
                      placeholder={operator === 'all' ? 'All %' : '20'}
                      onChange={(e) =>
                        changeThreshold(Math.max(0, Math.min(100, Number(e.target.value))))
                      }
                      className="w-full bg-[#121212] border border-white/15 focus:border-gold px-3 py-2 pr-8 rounded-xs text-xs text-paper font-mono focus:outline-none disabled:opacity-40"
                    />
                    <span className="absolute right-3 top-2 text-xs text-paper/40 font-mono">%</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-paper/60 font-semibold mb-1">
                    Category Scope
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => changeCategory(e.target.value)}
                    className="w-full bg-[#121212] border border-white/15 focus:border-gold px-3 py-2 rounded-xs text-xs text-paper focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-paper/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  placeholder="Search product title or slug..."
                  className="w-full bg-[#121212] border border-white/15 focus:border-gold pl-9 pr-3 py-2 rounded-xs text-xs text-paper focus:outline-none"
                />
              </div>
              <div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full bg-[#121212] border border-white/15 focus:border-gold px-3 py-2 rounded-xs text-xs text-paper focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Live Preview Table */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-paper/80 font-semibold flex items-center gap-2">
              <span>Live Preview:</span>
              <span className="px-2 py-0.5 rounded-xs bg-gold/15 border border-gold/40 text-gold font-mono text-[11px]">
                {selectedIds.length} of {candidateRows.length} matching selected
              </span>
            </div>

            {candidateRows.length > 0 && (
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="text-gold hover:underline cursor-pointer"
                >
                  Select All ({candidateRows.length})
                </button>
                <span className="text-white/20">|</span>
                <button
                  type="button"
                  onClick={handleDeselectAllVisible}
                  className="text-paper/60 hover:text-paper hover:underline cursor-pointer"
                >
                  Unselect All
                </button>
              </div>
            )}
          </div>

          <div className="border border-white/10 rounded-xs bg-[#111111] max-h-64 overflow-y-auto divide-y divide-white/5">
            {candidateRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-paper/45 space-y-1">
                <p className="font-medium text-paper/60">No products match this filter</p>
                <p className="text-[11px]">
                  {action === 'resume'
                    ? 'There are currently no paused product discounts matching your criteria.'
                    : 'Adjust the condition, percentage threshold, or category filter above.'}
                </p>
              </div>
            ) : (
              candidateRows.map(({ product, stats }) => {
                const isChecked =
                  selectionMode === 'rule'
                    ? !excludedIds.has(product.id)
                    : manualSelectedIds.has(product.id);

                const resumedPricing = calculateSellingPrice(
                  stats.basePrice,
                  stats.resolvedDiscountValue,
                  stats.resolvedDiscountType,
                  true
                );

                const afterPrice =
                  action === 'resume' ? resumedPricing.sellingPrice : stats.basePrice;

                return (
                  <label
                    key={product.id}
                    className={`flex items-center justify-between gap-3 p-3 cursor-pointer transition-colors ${
                      isChecked ? 'bg-[#191919] hover:bg-[#1F1F1F]' : 'opacity-50 hover:opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 transition-colors ${
                          isChecked
                            ? 'bg-gold border-gold text-ink'
                            : 'bg-[#121212] border-white/25'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRowCheck(product.id)}
                          className="sr-only"
                        />
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>

                      <div className="relative w-9 h-11 bg-stone rounded-xs overflow-hidden shrink-0 border border-white/10">
                        {product.featuredImage?.startsWith('data:') ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.featuredImage}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Image
                            src={product.featuredImage || '/hero-jewel.png'}
                            alt={product.name}
                            fill
                            sizes="36px"
                            className="object-cover"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">
                          {product.name}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-paper/50 mt-0.5 flex-wrap">
                          <span>{product.categoryLabel}</span>
                          <span>•</span>
                          <span className="font-mono text-gold-light">
                            {stats.resolvedDiscountType === 'flat'
                              ? `৳${stats.resolvedDiscountValue} flat (~${stats.effectiveDiscountPercent}%)`
                              : `${stats.effectiveDiscountPercent}% off`}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Before -> After Price */}
                    <div className="text-right shrink-0 font-mono text-[11px] space-y-0.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="text-paper/50">
                          ৳{formatPrice(product.price)}
                        </span>
                        <span className="text-paper/30">→</span>
                        <span
                          className={`font-bold ${
                            action === 'resume' ? 'text-emerald-400' : 'text-gold'
                          }`}
                        >
                          ৳{formatPrice(afterPrice)}
                        </span>
                      </div>
                      <span
                        className={`text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded-xs inline-block ${
                          action === 'resume'
                            ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/40'
                            : action === 'pause'
                            ? 'bg-amber-950/70 text-amber-300 border border-amber-700/40'
                            : 'bg-rose-950/70 text-rose-300 border border-rose-700/40'
                        }`}
                      >
                        {action === 'resume'
                          ? `${resumedPricing.discountPercent}% Active`
                          : action === 'pause'
                          ? '0% · Paused'
                          : '0% · Cleared'}
                      </span>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Welcome Offer Reminder */}
        <div className="p-3 rounded-xs bg-emerald-950/20 border border-emerald-600/30 flex items-center gap-2.5 text-[11px] text-emerald-200/90">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Welcome &amp; Visitor Offer Compatibility:</strong> Turning off a product&apos;s discount sets its regular selling price to full price without breaking your Welcome &amp; Visitor Offer rules—active visitor offers will still discount those products normally.
          </span>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 bg-[#171717] border-t border-white/10 shrink-0">
        <span className="text-[11px] text-paper/50">
          {selectedIds.length === 0
            ? 'Select at least one product above to apply.'
            : action === 'clear'
            ? 'Warning: Clearing permanently removes saved discount values.'
            : `${selectedIds.length} product${selectedIds.length === 1 ? '' : 's'} will be updated immediately.`}
        </span>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 bg-[#222222] hover:bg-[#2A2A2A] border border-white/10 text-paper/75 hover:text-paper text-xs rounded-xs transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={isSubmitting || selectedIds.length === 0}
            className={`px-4 py-2 text-xs font-bold rounded-xs transition-colors flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
              action === 'clear'
                ? 'bg-rose-700 hover:bg-rose-600 text-white'
                : 'bg-gold hover:bg-gold-light text-ink'
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Applying...</span>
              </>
            ) : (
              <span>{actionButtonLabel}</span>
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
}
