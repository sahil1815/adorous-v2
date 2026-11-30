'use client';

import React, { useMemo } from 'react';
import { PauseCircle, CheckCircle2 } from 'lucide-react';
import { calculateSellingPrice } from '@/lib/pricing';
import { formatPrice } from '@/lib/formatPrice';

interface ProductPricingEditorProps {
  basePrice: number | string;
  onBasePriceChange: (value: string) => void;
  discount: number | string;
  onDiscountChange: (value: string) => void;
  discountType: 'percent' | 'flat';
  onDiscountTypeChange: (value: 'percent' | 'flat') => void;
  discountEnabled: boolean;
  onDiscountEnabledChange: (value: boolean) => void;
}

export default function ProductPricingEditor({
  basePrice,
  onBasePriceChange,
  discount,
  onDiscountChange,
  discountType,
  onDiscountTypeChange,
  discountEnabled,
  onDiscountEnabledChange,
}: ProductPricingEditorProps) {
  const hasDiscountValue = discount !== '' && Number(discount) > 0;

  const calculatedPricing = useMemo(() => {
    return calculateSellingPrice(basePrice, discount, discountType, discountEnabled);
  }, [basePrice, discount, discountType, discountEnabled]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Base Price */}
        <div>
          <label className="block text-paper/70 uppercase tracking-widest text-[10px] mb-1 font-semibold">
            Price (৳) *
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2 text-gold font-sans font-semibold">৳</span>
            <input
              type="number"
              step="1"
              required
              min="1"
              value={basePrice}
              onChange={(e) => onBasePriceChange(e.target.value)}
              placeholder="e.g. 1750"
              className="w-full bg-[#1C1C1C] border border-white/15 focus:border-gold pl-7 pr-3 py-2 text-paper rounded-xs text-sm focus:outline-none font-semibold font-mono"
            />
          </div>
        </div>

        {/* Discount + Type + Pause/Active Switch */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
            <label className="block text-paper/70 uppercase tracking-widest text-[10px] font-semibold">
              Discount (Optional)
            </label>

            <div className="flex items-center gap-2">
              {/* Offer ON/OFF Toggle */}
              <label
                className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                title={
                  discountEnabled
                    ? 'Product discount is active. Toggle off to charge regular full price without erasing this discount.'
                    : 'Product discount is paused (0% applied on storefront). Toggle on to restore this discount.'
                }
              >
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={discountEnabled}
                  aria-label="Enable product discount"
                  checked={discountEnabled}
                  onChange={(e) => onDiscountEnabledChange(e.target.checked)}
                  className="sr-only peer"
                />
                <span
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold ${
                    discountEnabled
                      ? 'bg-emerald-500/80 border-emerald-400/60'
                      : 'bg-amber-950/70 border-amber-500/50'
                  }`}
                >
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow transition-transform ${
                      discountEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    discountEnabled ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {discountEnabled ? 'Active' : 'Paused'}
                </span>
              </label>

              {/* % Percent | ৳ Flat Switcher */}
              <div className="flex items-center bg-[#1C1C1C] border border-white/15 rounded-xs p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => onDiscountTypeChange('percent')}
                  className={`px-2 py-0.5 rounded-[2px] transition-colors font-medium cursor-pointer ${
                    discountType === 'percent'
                      ? 'bg-gold text-black font-semibold'
                      : 'text-paper/60 hover:text-paper'
                  }`}
                >
                  % Percent
                </button>
                <button
                  type="button"
                  onClick={() => onDiscountTypeChange('flat')}
                  className={`px-2 py-0.5 rounded-[2px] transition-colors font-medium cursor-pointer ${
                    discountType === 'flat'
                      ? 'bg-gold text-black font-semibold'
                      : 'text-paper/60 hover:text-paper'
                  }`}
                >
                  ৳ Flat
                </button>
              </div>
            </div>
          </div>

          <div className="relative">
            <span
              className={`absolute left-3 top-2 font-sans font-semibold ${
                !discountEnabled && hasDiscountValue ? 'text-amber-400/70' : 'text-paper/40'
              }`}
            >
              {discountType === 'percent' ? '%' : '৳'}
            </span>
            <input
              type="number"
              step="1"
              min="0"
              max={discountType === 'percent' ? 100 : undefined}
              value={discount}
              onChange={(e) => onDiscountChange(e.target.value)}
              placeholder={discountType === 'percent' ? 'e.g. 14' : 'e.g. 250'}
              className={`w-full bg-[#1C1C1C] border pl-7 py-2 rounded-xs text-xs focus:outline-none font-mono transition-colors ${
                !discountEnabled && hasDiscountValue
                  ? 'border-amber-500/40 text-paper/60 pr-28 focus:border-amber-400'
                  : 'border-white/15 text-paper pr-3 focus:border-gold'
              }`}
            />
            {!discountEnabled && hasDiscountValue && (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-xs bg-amber-950/90 border border-amber-500/40 text-amber-300 text-[9px] font-semibold uppercase tracking-wider pointer-events-none">
                Off · 0% Applied
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Live Price Preview Calculation Pill */}
      {Number(basePrice) > 0 && (
        <div
          className={`p-3 rounded-xs flex items-center justify-between flex-wrap gap-2 text-xs border transition-colors ${
            calculatedPricing.isPaused
              ? 'bg-amber-950/20 border-amber-500/35'
              : 'bg-[#1C1C1C] border-white/10'
          }`}
        >
          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <span className="text-paper/60 text-[11px] uppercase tracking-wider">Selling Price:</span>
            <span className="text-gold font-mono font-bold text-sm">
              ৳{formatPrice(calculatedPricing.sellingPrice)}
            </span>

            {calculatedPricing.discountAmount > 0 && (
              <>
                <span className="text-paper/40 line-through font-mono text-xs">
                  ৳{formatPrice(calculatedPricing.comparePrice)}
                </span>
                <span className="bg-emerald-950 text-emerald-400 border border-emerald-800/60 px-1.5 py-0.5 rounded-xs text-[10px] font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {calculatedPricing.discountPercent}% OFF (Save ৳{formatPrice(calculatedPricing.discountAmount)})
                  </span>
                </span>
              </>
            )}

            {calculatedPricing.isPaused && (
              <span className="bg-amber-950/80 text-amber-300 border border-amber-600/50 px-2 py-0.5 rounded-xs text-[10px] font-semibold inline-flex items-center gap-1">
                <PauseCircle className="w-3 h-3 text-amber-400" />
                <span>
                  Discount Off ({calculatedPricing.savedDiscountPercent}% saved · 0% on store)
                </span>
              </span>
            )}
          </div>

          <span className="text-[10px] text-paper/50 italic">
            {calculatedPricing.isPaused
              ? 'Paused: full price shown on store (Welcome & Visitor Offer still applies normally)'
              : calculatedPricing.discountAmount > 0
              ? 'Customers will see strikethrough compare price with discount badge'
              : 'Regular full price (no discount applied)'}
          </span>
        </div>
      )}
    </div>
  );
}
