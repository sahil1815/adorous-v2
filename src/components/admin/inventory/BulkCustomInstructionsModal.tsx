'use client';

import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import Image from 'next/image';
import {
  X,
  PenLine,
  Eye,
  EyeOff,
  Search,
  Loader2,
  Check,
  AlertTriangle,
  SlidersHorizontal,
  ListChecks,
} from 'lucide-react';
import { Product } from '@/types';
import { CATEGORIES } from '@/data/catalogue';
import {
  CUSTOM_NOTE_PRESETS,
  serializeCustomNoteConfig,
} from '@/lib/customInstructions';
import {
  bulkUpdateCustomInstructionsAction,
  CustomNoteUpdateSummary,
} from '@/app/actions/productActions';

type BulkActionType = 'enable' | 'disable';
type SelectionMode = 'category' | 'manual';

interface BulkCustomInstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onApplied: (
    updatedCount: number,
    updatedProducts: CustomNoteUpdateSummary[],
    action: BulkActionType
  ) => void;
}

export default function BulkCustomInstructionsModal({
  isOpen,
  onClose,
  products,
  onApplied,
}: BulkCustomInstructionsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [action, setAction] = useState<BulkActionType>('enable');
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('category');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [manualSearch, setManualSearch] = useState<string>('');
  const [manualSelectedIds, setManualSelectedIds] = useState<Set<string>>(new Set());

  const [applyCustomCopy, setApplyCustomCopy] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [overwriteExisting, setOverwriteExisting] = useState(false);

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

  // Native close & Safari backdrop light-dismiss fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      if (isOpen && !isSubmitting) {
        setErrorMsg(null);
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
      let downOutside = false;
      const onDown = (e: PointerEvent) => {
        downOutside = e.target === dialog && outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (downOutside && e.target === dialog && outside(e) && !isSubmitting) {
          dialog.close();
        }
        downOutside = false;
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupLightDismiss = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      cleanupLightDismiss?.();
    };
  }, [isOpen, isSubmitting, onClose]);

  const categoryFilteredProducts = useMemo(() => {
    if (categoryFilter === 'all') return products;
    if (categoryFilter === 'more') {
      return products.filter((p) => p.category === 'more' || p.category === 'umbrellas');
    }
    return products.filter((p) => p.category === categoryFilter);
  }, [products, categoryFilter]);

  const manualVisibleProducts = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    return categoryFilteredProducts.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.categoryLabel || '').toLowerCase().includes(q)
      );
    });
  }, [categoryFilteredProducts, manualSearch]);

  const targetProducts = useMemo(() => {
    const baseList =
      selectionMode === 'manual'
        ? products.filter((p) => manualSelectedIds.has(p.id))
        : categoryFilteredProducts;

    return baseList.filter((p) => {
      const currentlyEnabled = Boolean(p.hasCustomNote);
      if (action === 'enable') {
        return !currentlyEnabled || (applyCustomCopy && overwriteExisting);
      }
      return currentlyEnabled;
    });
  }, [
    selectionMode,
    products,
    manualSelectedIds,
    categoryFilteredProducts,
    action,
    applyCustomCopy,
    overwriteExisting,
  ]);

  const enabledCount = useMemo(
    () => products.filter((p) => Boolean(p.hasCustomNote)).length,
    [products]
  );

  const toggleManualId = (id: string) => {
    setManualSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisibleManual = () => {
    setManualSelectedIds((prev) => {
      const next = new Set(prev);
      manualVisibleProducts.forEach((p) => next.add(p.id));
      return next;
    });
  };

  const clearManualSelection = () => {
    setManualSelectedIds(new Set());
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (targetProducts.length === 0) {
      setErrorMsg('No products need to be updated with the current selection.');
      return;
    }

    setIsSubmitting(true);
    try {
      const serializedPrompt =
        action === 'enable' && applyCustomCopy
          ? serializeCustomNoteConfig({
              title: customTitle,
              prompt: customPrompt,
              category: categoryFilter !== 'all' ? categoryFilter : undefined,
            })
          : undefined;

      const res = await bulkUpdateCustomInstructionsAction({
        action,
        category: selectionMode === 'category' ? categoryFilter : undefined,
        productIds: targetProducts.map((p) => p.id),
        customNotePrompt: serializedPrompt,
        overwriteExistingPrompts: overwriteExisting,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update custom instructions.');
        setIsSubmitting(false);
        return;
      }

      onApplied(res.updatedCount || 0, res.updatedProducts || [], action);
      setIsSubmitting(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while applying bulk update.');
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as any)}
      className="m-auto bg-transparent p-3 sm:p-4 max-w-3xl w-full backdrop:bg-black/80 backdrop:backdrop-blur-xs open:flex items-center justify-center"
    >
      <div className="bg-[#141414] border border-gold/35 rounded-xs w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-paper">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#181613] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xs bg-gold/15 border border-gold/40 flex items-center justify-center text-gold shrink-0">
              <PenLine className="w-4 h-4" />
            </div>
            <div>
              <h2 id={titleId} className="text-base font-bold text-white tracking-tight">
                Custom Instructions Manager
              </h2>
              <p className="text-[11px] text-paper/60 mt-0.5">
                Show or hide the Custom Instructions box across Product Pages &amp; Carts ({enabledCount} of {products.length} currently ON)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 text-paper/50 hover:text-white rounded-xs transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xs bg-red-950/60 border border-red-600/40 text-red-200 text-xs flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Action Choice */}
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-widest text-paper/60 font-semibold block">
              1. Choose Action
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAction('enable')}
                className={`p-3 rounded-xs border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                  action === 'enable'
                    ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
                    : 'bg-[#1A1A1A] border-white/10 text-paper/60 hover:border-white/25'
                }`}
              >
                <Eye className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <div>
                  <span className="text-xs font-bold block">Show Custom Instructions</span>
                  <span className="text-[11px] text-paper/60 block mt-0.5">
                    Display custom instructions box on PDP &amp; Cart Drawer
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAction('disable')}
                className={`p-3 rounded-xs border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                  action === 'disable'
                    ? 'bg-amber-950/40 border-amber-500/60 text-amber-200'
                    : 'bg-[#1A1A1A] border-white/10 text-paper/60 hover:border-white/25'
                }`}
              >
                <EyeOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <span className="text-xs font-bold block">Hide Custom Instructions</span>
                  <span className="text-[11px] text-paper/60 block mt-0.5">
                    Hide box from Product Page &amp; Cart (preserves saved prompt)
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: Target Scope */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] uppercase tracking-widest text-paper/60 font-semibold">
                2. Select Target Products
              </span>
              <div className="inline-flex bg-[#1C1C1C] p-0.5 rounded-xs border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectionMode('category')}
                  className={`px-2.5 py-1 rounded-xs flex items-center gap-1 transition-colors cursor-pointer ${
                    selectionMode === 'category'
                      ? 'bg-gold text-ink font-semibold'
                      : 'text-paper/60 hover:text-paper'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>By Category</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectionMode('manual')}
                  className={`px-2.5 py-1 rounded-xs flex items-center gap-1 transition-colors cursor-pointer ${
                    selectionMode === 'manual'
                      ? 'bg-gold text-ink font-semibold'
                      : 'text-paper/60 hover:text-paper'
                  }`}
                >
                  <ListChecks className="w-3 h-3" />
                  <span>Pick Products ({manualSelectedIds.size})</span>
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2.5 py-1 rounded-xs text-[11px] transition-colors cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-gold text-ink font-semibold'
                    : 'bg-[#1C1C1C] text-paper/70 hover:text-paper border border-white/10'
                }`}
              >
                All Categories ({products.length})
              </button>
              {CATEGORIES.map((cat) => {
                const catProds =
                  cat.slug === 'more'
                    ? products.filter((p) => p.category === 'more' || p.category === 'umbrellas')
                    : products.filter((p) => p.category === cat.slug);
                const catOn = catProds.filter((p) => Boolean(p.hasCustomNote)).length;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setCategoryFilter(cat.slug)}
                    className={`px-2.5 py-1 rounded-xs text-[11px] transition-colors cursor-pointer ${
                      categoryFilter === cat.slug
                        ? 'bg-gold text-ink font-semibold'
                        : 'bg-[#1C1C1C] text-paper/70 hover:text-paper border border-white/10'
                    }`}
                  >
                    {cat.name} ({catOn}/{catProds.length} ON)
                  </button>
                );
              })}
            </div>

            {/* Manual Picker */}
            {selectionMode === 'manual' && (
              <div className="space-y-2 bg-[#101010] border border-white/10 rounded-xs p-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-paper/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                      placeholder="Search product by name..."
                      className="w-full bg-[#1A1A1A] border border-white/15 focus:border-gold rounded-xs pl-8 pr-3 py-1.5 text-xs text-paper placeholder:text-paper/40 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={selectAllVisibleManual}
                    className="px-2.5 py-1.5 bg-[#1C1C1C] hover:bg-gold/15 border border-white/10 text-[11px] text-gold rounded-xs cursor-pointer"
                  >
                    Select Visible
                  </button>
                  {manualSelectedIds.size > 0 && (
                    <button
                      type="button"
                      onClick={clearManualSelection}
                      className="px-2 py-1.5 text-[11px] text-paper/50 hover:text-paper underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-white/5 border border-white/5 rounded-xs">
                  {manualVisibleProducts.length === 0 ? (
                    <div className="py-6 text-center text-xs text-paper/40">
                      No products match this filter.
                    </div>
                  ) : (
                    manualVisibleProducts.map((p) => {
                      const isChecked = manualSelectedIds.has(p.id);
                      const isOn = Boolean(p.hasCustomNote);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleManualId(p.id)}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            isChecked ? 'bg-gold/10' : 'hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                isChecked
                                  ? 'bg-gold border-gold text-ink'
                                  : 'border-white/25 bg-[#1C1C1C]'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <div className="relative w-8 h-9 rounded-xs overflow-hidden bg-stone shrink-0 border border-white/10">
                              {p.featuredImage?.startsWith('data:') ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={p.featuredImage} alt={p.name} className="w-full h-full object-cover" />
                              ) : (
                                <Image
                                  src={p.featuredImage || '/hero-jewel.png'}
                                  alt={p.name}
                                  fill
                                  sizes="32px"
                                  className="object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-medium text-paper block truncate">
                                {p.name}
                              </span>
                              <span className="text-[10px] text-paper/45 block">
                                {p.categoryLabel}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-xs font-semibold shrink-0 ${
                              isOn
                                ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-600/40'
                                : 'bg-white/5 text-paper/40 border border-white/10'
                            }`}
                          >
                            {isOn ? 'ON' : 'Hidden'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Step 3: Optional Shared Title / Prompt when enabling */}
          {action === 'enable' && (
            <div className="space-y-3 bg-[#181818] border border-white/10 rounded-xs p-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-white block">
                    Customize Box Heading &amp; Prompt (Optional)
                  </span>
                  <span className="text-[11px] text-paper/55 block">
                    Leave unchecked to keep each product&apos;s existing or smart category-default wording.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={applyCustomCopy}
                  onChange={(e) => setApplyCustomCopy(e.target.checked)}
                  className="h-4 w-4 accent-[#C6A96E] rounded-xs cursor-pointer shrink-0"
                />
              </label>

              {applyCustomCopy && (
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_NOTE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setCustomTitle(preset.title);
                          setCustomPrompt(preset.prompt);
                        }}
                        className="px-2 py-1 rounded-xs bg-[#222222] hover:bg-gold/15 border border-white/10 hover:border-gold/40 text-[10px] text-paper/80 hover:text-gold transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Box heading (e.g. Custom Instructions / Personalization)"
                      className="w-full bg-[#1C1C1C] border border-white/20 focus:border-gold rounded-xs px-2.5 py-1.5 text-xs text-paper placeholder:text-paper/35 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      placeholder="Helper prompt shown to customer..."
                      className="w-full bg-[#1C1C1C] border border-white/20 focus:border-gold rounded-xs px-2.5 py-1.5 text-xs text-paper placeholder:text-paper/35 focus:outline-none"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-[11px] text-paper/75 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overwriteExisting}
                      onChange={(e) => setOverwriteExisting(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#C6A96E] rounded-xs cursor-pointer"
                    />
                    <span>Also overwrite prompts on products that already have a custom prompt saved</span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#181613] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-paper/70">
            Will update{' '}
            <strong className="text-gold font-mono">{targetProducts.length}</strong>{' '}
            {targetProducts.length === 1 ? 'product' : 'products'}
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-2 text-xs text-paper/70 hover:text-white rounded-xs border border-white/10 bg-[#1C1C1C] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || targetProducts.length === 0}
              className={`px-4 py-2 text-xs font-bold rounded-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                action === 'enable'
                  ? 'bg-gold hover:bg-gold-light text-ink'
                  : 'bg-amber-500 hover:bg-amber-400 text-ink'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : action === 'enable' ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show on {targetProducts.length} {targetProducts.length === 1 ? 'Product' : 'Products'}</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide on {targetProducts.length} {targetProducts.length === 1 ? 'Product' : 'Products'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
