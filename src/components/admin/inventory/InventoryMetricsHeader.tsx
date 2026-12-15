'use client';

import React from 'react';
import {
  Eye,
  EyeOff,
  PackageCheck,
  AlertTriangle,
  PackageX,
} from 'lucide-react';
import type {
  StockFilterOption,
  VisibilityFilterOption,
} from '@/lib/stockStatus';

interface InventoryMetricsHeaderProps {
  totalItems: number;
  visibleCount: number;
  hiddenCount: number;
  inStockCount: number;
  lowStockCount: number;
  soldOutCount: number;
  visibilityFilter: VisibilityFilterOption;
  stockFilter: StockFilterOption;
  onResetTopFilters: () => void;
  onSelectVisibilityCard: (filter: 'visible' | 'hidden') => void;
  onSelectStockCard: (filter: 'in_stock' | 'stock_alert' | 'sold_out') => void;
}

export default function InventoryMetricsHeader({
  totalItems,
  visibleCount,
  hiddenCount,
  inStockCount,
  lowStockCount,
  soldOutCount,
  visibilityFilter,
  stockFilter,
  onResetTopFilters,
  onSelectVisibilityCard,
  onSelectStockCard,
}: InventoryMetricsHeaderProps) {
  const stockAlertCount = lowStockCount + soldOutCount;
  const isAllActive = visibilityFilter === 'all' && stockFilter === 'all';

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
      {/* 1. Total Designs */}
      <button
        type="button"
        aria-pressed={isAllActive}
        onClick={onResetTopFilters}
        className={`text-left bg-[#171717] border p-4 rounded-xs transition-all cursor-pointer ${
          isAllActive
            ? 'border-white/40 bg-[#1c1c1c] shadow-sm ring-1 ring-white/20'
            : 'border-white/10 hover:border-white/30'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider text-zinc-400 block font-bold">
          Total Designs
        </span>
        <span className="text-3xl font-extrabold tabular-nums tracking-tight text-white mt-1 block">
          {totalItems}
        </span>
        <span className="text-xs text-zinc-400 font-medium">Active catalog</span>
      </button>

      {/* 2. Live on Store */}
      <button
        type="button"
        aria-pressed={visibilityFilter === 'visible'}
        onClick={() => onSelectVisibilityCard('visible')}
        className={`text-left bg-[#171717] border p-4 rounded-xs transition-all cursor-pointer ${
          visibilityFilter === 'visible'
            ? 'border-emerald-500 bg-emerald-950/30 shadow-sm ring-1 ring-emerald-500/40'
            : 'border-emerald-600/40 hover:border-emerald-500/70 hover:bg-emerald-950/20'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>Live on Store</span>
        </span>
        <span className="text-3xl font-extrabold tabular-nums tracking-tight text-emerald-400 mt-1 block">
          {visibleCount}
        </span>
        <span className="text-xs text-emerald-300/80 font-medium">
          Discoverable to shoppers
        </span>
      </button>

      {/* 3. Hidden from Store */}
      <button
        type="button"
        aria-pressed={visibilityFilter === 'hidden'}
        onClick={() => onSelectVisibilityCard('hidden')}
        className={`text-left bg-[#171717] border p-4 rounded-xs transition-all cursor-pointer ${
          visibilityFilter === 'hidden'
            ? 'border-amber-500 bg-amber-950/30 shadow-sm ring-1 ring-amber-500/40'
            : 'border-amber-600/40 hover:border-amber-500/70 hover:bg-amber-950/20'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1.5">
          <EyeOff className="w-3.5 h-3.5 shrink-0" />
          <span>Hidden from Store</span>
        </span>
        <span className="text-3xl font-extrabold tabular-nums tracking-tight text-amber-400 mt-1 block">
          {hiddenCount}
        </span>
        <span className="text-xs text-amber-300/80 font-medium">
          Private / draft pieces
        </span>
      </button>

      {/* 4. In Stock */}
      <button
        type="button"
        aria-pressed={stockFilter === 'in_stock'}
        onClick={() => onSelectStockCard('in_stock')}
        className={`text-left bg-[#171717] border p-4 rounded-xs transition-all cursor-pointer ${
          stockFilter === 'in_stock'
            ? 'border-emerald-400 bg-emerald-950/25 shadow-sm ring-1 ring-emerald-400/40'
            : 'border-white/10 hover:border-emerald-500/50 hover:bg-emerald-950/15'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider text-zinc-300 font-bold flex items-center gap-1.5">
          <PackageCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>In Stock</span>
        </span>
        <span className="text-3xl font-extrabold tabular-nums tracking-tight text-white mt-1 block">
          {inStockCount}
        </span>
        <span className="text-xs text-zinc-400 font-medium">
          Ready for dispatch
        </span>
      </button>

      {/* 5. Stock Alert (Low + Sold Out) */}
      <button
        type="button"
        aria-pressed={stockFilter === 'stock_alert'}
        onClick={() => onSelectStockCard('stock_alert')}
        className={`text-left bg-[#171717] border p-4 rounded-xs transition-all cursor-pointer ${
          stockFilter === 'stock_alert'
            ? 'border-orange-500 bg-orange-950/35 shadow-sm ring-1 ring-orange-500/40'
            : 'border-orange-600/40 hover:border-orange-500/70 hover:bg-orange-950/20'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider text-orange-400 font-bold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Stock Alert</span>
        </span>
        <span className="text-3xl font-extrabold tabular-nums tracking-tight text-orange-400 mt-1 block">
          {stockAlertCount}
        </span>
        <span className="text-xs text-orange-300/80 font-medium">
          {lowStockCount} low · {soldOutCount} sold out
        </span>
      </button>

      {/* 6. Sold Out */}
      <button
        type="button"
        aria-pressed={stockFilter === 'sold_out'}
        onClick={() => onSelectStockCard('sold_out')}
        className={`text-left bg-[#171717] border p-4 rounded-xs transition-all cursor-pointer ${
          stockFilter === 'sold_out'
            ? 'border-rose-500 bg-rose-950/35 shadow-sm ring-1 ring-rose-500/40'
            : 'border-rose-600/40 hover:border-rose-500/70 hover:bg-rose-950/20'
        }`}
      >
        <span className="text-[11px] uppercase tracking-wider text-rose-400 font-bold flex items-center gap-1.5">
          <PackageX className="w-3.5 h-3.5 shrink-0" />
          <span>Sold Out</span>
        </span>
        <span className="text-3xl font-extrabold tabular-nums tracking-tight text-rose-400 mt-1 block">
          {soldOutCount}
        </span>
        <span className="text-xs text-rose-300/80 font-medium">
          Out of stock (0 pcs)
        </span>
      </button>
    </div>
  );
}
