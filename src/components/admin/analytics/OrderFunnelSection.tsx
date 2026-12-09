'use client';

import React from 'react';
import { FunnelStep, OperationalRates, MetricDelta } from './types';
import { formatPrice } from '@/lib/formatPrice';
import {
  RotateCcw,
  XCircle,
  CheckCircle2,
  Layers,
} from 'lucide-react';

interface OrderFunnelSectionProps {
  funnelSteps: FunnelStep[];
  operationalRates: OperationalRates;
  compareWithPrevious: boolean;
}

function formatRateDeltaText(
  delta: MetricDelta | undefined,
  labels: { up: string; down: string }
): string | null {
  if (!delta || delta.percentChange === null) return null;
  const suffix = delta.unit === 'pp' ? ' pp' : '%';
  if (delta.trend === 'neutral' || delta.percentChange === 0) {
    return `No change (0${suffix})`;
  }
  if (delta.trend === 'up') {
    return `↑ ${labels.up} ${delta.percentChange}${suffix}`;
  }
  return `↓ ${labels.down} ${delta.percentChange}${suffix}`;
}

export default function OrderFunnelSection({
  funnelSteps,
  operationalRates,
  compareWithPrevious,
}: OrderFunnelSectionProps) {
  const {
    returnRate,
    cancelRate,
    deliverySuccessRate,
    returnedCount,
    cancelledCount,
    deliveredCount,
    completedCount,
    activePipelineCount,
    totalOrders,
    deliveredShareOfTotal,
    activeShareOfTotal,
    returnedShareOfTotal,
    cancelledShareOfTotal,
    deltaReturnRate,
    deltaCancelRate,
    deltaSuccessRate,
  } = operationalRates;

  const rtoDeltaText = compareWithPrevious
    ? formatRateDeltaText(deltaReturnRate, { up: 'Up', down: 'Down' })
    : null;
  const cancelDeltaText = compareWithPrevious
    ? formatRateDeltaText(deltaCancelRate, { up: 'Up', down: 'Down' })
    : null;
  const successDeltaText = compareWithPrevious
    ? formatRateDeltaText(deltaSuccessRate, { up: 'Up', down: 'Down' })
    : null;

  return (
    <div className="space-y-4">
      {/* 1. Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-base font-bold text-white tracking-tight">
              Order Fulfillment Funnel & Logistics Velocity
            </h2>
            <span className="bg-white/5 text-zinc-300 text-[10px] font-mono px-2 py-0.5 rounded-xs border border-white/10">
              End-to-End COD
            </span>
          </div>
          <p className="text-xs text-zinc-400 font-medium mt-0.5">
            Stage-by-stage progression from initial checkout through verification, courier dispatch, and final delivery.
          </p>
        </div>
        <Layers className="w-4 h-4 text-gold shrink-0" />
      </div>

      {/* 2. Horizontal Interactive Funnel */}
      <div className="bg-[#171717] border border-white/10 p-5 rounded-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 relative">
          {funnelSteps.map((step, idx) => {
            return (
              <div
                key={step.id}
                className={`relative p-3.5 rounded-xs border ${step.borderColor} ${step.bgTint} flex flex-col justify-between space-y-3 transition-all hover:bg-white/5`}
              >
                {/* Step Header */}
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                    {step.label}
                  </span>
                  <span
                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-xs border shrink-0"
                    style={{ borderColor: step.borderColor, color: step.color }}
                  >
                    {step.percentOfTotal}%
                  </span>
                </div>

                {/* Step Big Number & Value */}
                <div>
                  <div
                    className="text-2xl font-extrabold font-mono tracking-tight"
                    style={{ color: step.color }}
                  >
                    {step.count}
                  </div>
                  <span className="text-xs text-zinc-400 font-mono block mt-0.5">
                    ৳{formatPrice(step.value)}
                  </span>
                </div>

                {/* Step Conversion rate from previous step */}
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-zinc-400">
                  {idx === 0 ? (
                    <span className="text-gold-light/80 font-medium">Top of Funnel</span>
                  ) : (
                    <span className="flex items-center space-x-1 text-emerald-400/90 font-mono">
                      <span>Conv:</span>
                      <strong className="text-emerald-300">{step.conversionFromPrev}%</strong>
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-500 uppercase">Stage {idx + 1}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* 100%-Normalized Outcome Breakdown Bar (All Placed Orders) */}
        <div className="space-y-2">
          <div className="w-full bg-[#121212] rounded-xs h-2.5 overflow-hidden flex border border-white/5">
            <div
              style={{ width: `${deliveredShareOfTotal}%` }}
              className="bg-emerald-500 h-full transition-all duration-500"
              title={`Delivered: ${deliveredCount} of ${totalOrders} (${deliveredShareOfTotal}%)`}
            />
            <div
              style={{ width: `${activeShareOfTotal}%` }}
              className="bg-sky-400 h-full transition-all duration-500"
              title={`In Progress / In Transit: ${activePipelineCount} of ${totalOrders} (${activeShareOfTotal}%)`}
            />
            <div
              style={{ width: `${returnedShareOfTotal}%` }}
              className="bg-rose-500 h-full transition-all duration-500"
              title={`Returned (RTO): ${returnedCount} of ${totalOrders} (${returnedShareOfTotal}%)`}
            />
            <div
              style={{ width: `${cancelledShareOfTotal}%` }}
              className="bg-amber-600 h-full transition-all duration-500"
              title={`Cancelled: ${cancelledCount} of ${totalOrders} (${cancelledShareOfTotal}%)`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-emerald-500 inline-block" />
                <span>Delivered {deliveredShareOfTotal}% ({deliveredCount})</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-sky-400 inline-block" />
                <span>In Progress {activeShareOfTotal}% ({activePipelineCount})</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-rose-500 inline-block" />
                <span>RTO {returnedShareOfTotal}% ({returnedCount})</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-amber-600 inline-block" />
                <span>Cancelled {cancelledShareOfTotal}% ({cancelledCount})</span>
              </span>
            </div>
            <span className="text-zinc-500">{totalOrders} total placed</span>
          </div>
        </div>
      </div>

      {/* 3. Operational Drop-off & Rate Summary Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Return Rate (RTO) Tile */}
        <div className="bg-[#171717] border border-rose-700/40 p-4 rounded-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-rose-300 tracking-wider">
              Return on Delivery (RTO %)
            </span>
            <RotateCcw className="w-4 h-4 text-rose-400" />
          </div>

          <div className="flex items-baseline justify-between">
            <div className="text-3xl font-extrabold text-rose-200 font-mono tracking-tight">
              {returnRate !== null ? `${returnRate}%` : '—'}
            </div>
            <span
              className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-xs border ${
                returnRate === null
                  ? 'bg-zinc-800/60 text-zinc-400 border-zinc-700/50'
                  : returnRate <= 5
                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50'
                  : returnRate <= 10
                  ? 'bg-amber-950/60 text-amber-300 border-amber-800/50'
                  : 'bg-rose-950/60 text-rose-300 border-rose-800/50'
              }`}
            >
              {returnRate === null
                ? 'No Completed'
                : returnRate <= 5
                ? 'Healthy (<5%)'
                : returnRate <= 10
                ? 'Attention Needed'
                : 'High Risk'}
            </span>
          </div>

          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-rose-300/80 gap-2">
            <span>
              {returnedCount} of {completedCount} completed parcels
            </span>
            {rtoDeltaText && <span className="font-mono text-[11px] shrink-0">{rtoDeltaText}</span>}
          </div>
        </div>

        {/* Cancellation Rate Tile */}
        <div className="bg-[#171717] border border-amber-600/40 p-4 rounded-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-amber-300 tracking-wider">
              Pre-Dispatch Cancellation Rate
            </span>
            <XCircle className="w-4 h-4 text-amber-400" />
          </div>

          <div className="flex items-baseline justify-between">
            <div className="text-3xl font-extrabold text-amber-200 font-mono tracking-tight">
              {cancelRate}%
            </div>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-xs border bg-amber-950/60 text-amber-300 border-amber-800/50">
              {cancelRate <= 3 ? 'Standard (<3%)' : 'Verification Drop'}
            </span>
          </div>

          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-amber-300/80 gap-2">
            <span>
              {cancelledCount} of {totalOrders} placed orders
            </span>
            {cancelDeltaText && (
              <span className="font-mono text-[11px] shrink-0">{cancelDeltaText}</span>
            )}
          </div>
        </div>

        {/* Delivery Success Rate Tile */}
        <div className="bg-[#171717] border border-emerald-600/40 p-4 rounded-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-emerald-300 tracking-wider">
              Logistics Delivery Success
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="flex items-baseline justify-between">
            <div className="text-3xl font-extrabold text-emerald-300 font-mono tracking-tight">
              {deliverySuccessRate !== null ? `${deliverySuccessRate}%` : '—'}
            </div>
            <span
              className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-xs border ${
                deliverySuccessRate === null
                  ? 'bg-zinc-800/60 text-zinc-400 border-zinc-700/50'
                  : 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50'
              }`}
            >
              {deliverySuccessRate === null
                ? 'No Completed'
                : deliverySuccessRate >= 90
                ? 'High Fulfillment'
                : 'Logistics Action'}
            </span>
          </div>

          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-emerald-300/80 gap-2">
            <span>
              {deliveredCount} of {completedCount} completed parcels
            </span>
            {successDeltaText && (
              <span className="font-mono text-[11px] shrink-0">{successDeltaText}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
