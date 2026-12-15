'use client';

import React from 'react';
import {
  Search,
  Eye,
  EyeOff,
  X,
  Percent,
  PauseCircle,
  PenLine,
  PackageCheck,
  AlertTriangle,
  AlertCircle,
  PackageX,
} from 'lucide-react';
import { CATEGORIES } from '@/data/catalogue';
import { Product } from '@/types';
import type {
  StockFilterOption,
  VisibilityFilterOption,
} from '@/lib/stockStatus';

export type DiscountFilterOption = 'all' | 'active' | 'paused' | 'none';
export type CustomNoteFilterOption = 'all' | 'enabled' | 'disabled';

interface InventoryFiltersBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  visibilityFilter: VisibilityFilterOption;
  onVisibilityChange: (filter: VisibilityFilterOption) => void;
  stockFilter: StockFilterOption;
  onStockFilterChange: (filter: StockFilterOption) => void;
  inStockCount: number;
  lowStockCount: number;
  soldOutCount: number;
  discountFilter: DiscountFilterOption;
  onDiscountFilterChange: (filter: DiscountFilterOption) => void;
  activeDiscountCount: number;
  pausedDiscountCount: number;
  noDiscountCount: number;
  customNoteFilter: CustomNoteFilterOption;
  onCustomNoteFilterChange: (filter: CustomNoteFilterOption) => void;
  customNoteEnabledCount: number;
  customNoteDisabledCount: number;
  activeProducts: Product[];
  visibleCount: number;
  hiddenCount: number;
}

export default function InventoryFiltersBar({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  visibilityFilter,
  onVisibilityChange,
  stockFilter,
  onStockFilterChange,
  inStockCount,
  lowStockCount,
  soldOutCount,
  discountFilter,
  onDiscountFilterChange,
  activeDiscountCount,
  pausedDiscountCount,
  noDiscountCount,
  customNoteFilter,
  onCustomNoteFilterChange,
  customNoteEnabledCount,
  customNoteDisabledCount,
  activeProducts,
  visibleCount,
  hiddenCount,
}: InventoryFiltersBarProps) {
  const stockAlertCount = lowStockCount + soldOutCount;
  const isFiltered =
    selectedCategory !== 'all' ||
    visibilityFilter !== 'all' ||
    stockFilter !== 'all' ||
    discountFilter !== 'all' ||
    customNoteFilter !== 'all' ||
    searchQuery.trim() !== '';

  return (
    <div className="bg-[#171717] border border-white/10 p-5 rounded-xs space-y-4">
      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-paper/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search designs by title, category, or slug..."
          className="w-full h-11 pl-10 pr-9 bg-[#222222] border border-white/10 rounded-xs text-xs text-paper placeholder:text-paper/40 focus:outline-none focus:border-gold transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-paper/40 hover:text-paper p-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
        <button
          type="button"
          onClick={() => onCategoryChange('all')}
          className={`px-3 py-1.5 rounded-xs text-[11px] transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-gold text-ink font-semibold'
              : 'bg-[#222222] text-paper/70 hover:text-paper'
          }`}
        >
          All Categories ({activeProducts.length})
        </button>
        {CATEGORIES.map((cat) => {
          const count = activeProducts.filter(
            (p) => p.category === cat.slug || (cat.slug === 'more' && p.category === 'umbrellas')
          ).length;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => onCategoryChange(cat.slug)}
              className={`px-3 py-1.5 rounded-xs text-[11px] transition-colors cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-gold text-ink font-semibold'
                  : 'bg-[#222222] text-paper/70 hover:text-paper'
              }`}
            >
              {cat.name} ({count})
            </button>
          );
        })}
      </div>

      {/* Visibility Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[10px] uppercase font-semibold text-paper/40 tracking-wider mr-1">
            Store Visibility:
          </span>
          <button
            type="button"
            onClick={() => onVisibilityChange('all')}
            className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
              visibilityFilter === 'all'
                ? 'bg-paper/20 text-paper border border-white/20 font-semibold'
                : 'bg-[#222222] text-paper/60 hover:text-paper border border-transparent'
            }`}
          >
            All Pieces ({activeProducts.length})
          </button>
          <button
            type="button"
            onClick={() => onVisibilityChange('visible')}
            className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
              visibilityFilter === 'visible'
                ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/50 font-semibold'
                : 'bg-[#222222] text-paper/60 hover:text-emerald-300 border border-transparent'
            }`}
          >
            <Eye className="w-3 h-3 text-emerald-400" />
            <span>Live on Store ({visibleCount})</span>
          </button>
          <button
            type="button"
            onClick={() => onVisibilityChange('hidden')}
            className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
              visibilityFilter === 'hidden'
                ? 'bg-amber-950/60 text-amber-300 border border-amber-500/50 font-semibold'
                : 'bg-[#222222] text-paper/60 hover:text-amber-300 border border-transparent'
            }`}
          >
            <EyeOff className="w-3 h-3 text-amber-400" />
            <span>Hidden Pieces ({hiddenCount})</span>
          </button>
        </div>

        {isFiltered && (
          <button
            type="button"
            onClick={() => {
              onCategoryChange('all');
              onVisibilityChange('all');
              onStockFilterChange('all');
              onDiscountFilterChange('all');
              onCustomNoteFilterChange('all');
              onSearchChange('');
            }}
            className="text-[11px] text-paper/40 hover:text-gold underline transition-colors cursor-pointer"
          >
            Reset all filters
          </button>
        )}
      </div>

      {/* Stock Status Filter Row */}
      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/5 text-xs">
        <span className="text-[10px] uppercase font-semibold text-paper/40 tracking-wider mr-1">
          Stock Status:
        </span>
        <button
          type="button"
          onClick={() => onStockFilterChange('all')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
            stockFilter === 'all'
              ? 'bg-paper/20 text-paper border border-white/20 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-paper border border-transparent'
          }`}
        >
          All Stock ({activeProducts.length})
        </button>
        <button
          type="button"
          onClick={() => onStockFilterChange('in_stock')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            stockFilter === 'in_stock'
              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-emerald-300 border border-transparent'
          }`}
        >
          <PackageCheck className="w-3 h-3 text-emerald-400" />
          <span>In Stock ({inStockCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onStockFilterChange('stock_alert')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            stockFilter === 'stock_alert'
              ? 'bg-orange-950/60 text-orange-300 border border-orange-500/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-orange-300 border border-transparent'
          }`}
        >
          <AlertTriangle className="w-3 h-3 text-orange-400" />
          <span>Stock Alerts ({stockAlertCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onStockFilterChange('low_stock')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            stockFilter === 'low_stock'
              ? 'bg-amber-950/60 text-amber-300 border border-amber-500/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-amber-300 border border-transparent'
          }`}
        >
          <AlertCircle className="w-3 h-3 text-amber-400" />
          <span>Low Stock ({lowStockCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onStockFilterChange('sold_out')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            stockFilter === 'sold_out'
              ? 'bg-rose-950/60 text-rose-300 border border-rose-500/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-rose-300 border border-transparent'
          }`}
        >
          <PackageX className="w-3 h-3 text-rose-400" />
          <span>Sold Out ({soldOutCount})</span>
        </button>
      </div>

      {/* Discount Offer Filter Row */}
      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/5 text-xs">
        <span className="text-[10px] uppercase font-semibold text-paper/40 tracking-wider mr-1">
          Discount Offer:
        </span>
        <button
          type="button"
          onClick={() => onDiscountFilterChange('all')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
            discountFilter === 'all'
              ? 'bg-paper/20 text-paper border border-white/20 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-paper border border-transparent'
          }`}
        >
          All Offers ({activeProducts.length})
        </button>
        <button
          type="button"
          onClick={() => onDiscountFilterChange('active')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            discountFilter === 'active'
              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-emerald-300 border border-transparent'
          }`}
        >
          <Percent className="w-3 h-3 text-emerald-400" />
          <span>Discount Active ({activeDiscountCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onDiscountFilterChange('paused')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            discountFilter === 'paused'
              ? 'bg-amber-950/60 text-amber-300 border border-amber-500/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-amber-300 border border-transparent'
          }`}
        >
          <PauseCircle className="w-3 h-3 text-amber-400" />
          <span>Offer Paused ({pausedDiscountCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onDiscountFilterChange('none')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
            discountFilter === 'none'
              ? 'bg-zinc-800 text-zinc-200 border border-white/25 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-paper border border-transparent'
          }`}
        >
          Regular Price ({noDiscountCount})
        </button>
      </div>

      {/* Custom Instructions Filter Row */}
      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/5 text-xs">
        <span className="text-[10px] uppercase font-semibold text-paper/40 tracking-wider mr-1">
          Custom Instructions:
        </span>
        <button
          type="button"
          onClick={() => onCustomNoteFilterChange('all')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
            customNoteFilter === 'all'
              ? 'bg-paper/20 text-paper border border-white/20 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-paper border border-transparent'
          }`}
        >
          All ({activeProducts.length})
        </button>
        <button
          type="button"
          onClick={() => onCustomNoteFilterChange('enabled')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors flex items-center space-x-1.5 cursor-pointer ${
            customNoteFilter === 'enabled'
              ? 'bg-gold/20 text-gold-light border border-gold/50 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-gold-light border border-transparent'
          }`}
        >
          <PenLine className="w-3 h-3 text-gold" />
          <span>Shown on Store &amp; Cart ({customNoteEnabledCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onCustomNoteFilterChange('disabled')}
          className={`px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
            customNoteFilter === 'disabled'
              ? 'bg-zinc-800 text-zinc-200 border border-white/25 font-semibold'
              : 'bg-[#222222] text-paper/60 hover:text-paper border border-transparent'
          }`}
        >
          Hidden ({customNoteDisabledCount})
        </button>
      </div>
    </div>
  );
}
