'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Download,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Users,
  Sparkles,
  FileSpreadsheet,
  Info,
  TrendingUp,
} from 'lucide-react';
import type {
  MetaExportWindow,
  MetaValueMode,
  MetaExportAudit,
  MetaExportMetrics,
  MetaCustomerListRow,
} from '@/lib/metaCustomerList';

interface MetaExportPreviewPayload {
  success: boolean;
  error?: string;
  audit: MetaExportAudit;
  metrics: MetaExportMetrics;
  topRows: MetaCustomerListRow[];
  lowestRows: MetaCustomerListRow[];
}

interface MetaAudienceExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const WINDOW_OPTIONS: { value: MetaExportWindow; label: string; hint: string }[] = [
  { value: 'all', label: 'All Time', hint: 'Largest seed (Recommended)' },
  { value: '365d', label: 'Last 365 Days', hint: 'Past year' },
  { value: '180d', label: 'Last 180 Days', hint: 'Recent 6 months' },
  { value: '90d', label: 'Last 90 Days', hint: 'Recent quarter' },
  { value: '60d', label: 'Last 60 Days', hint: 'Compare vs Pixel' },
];

function formatBdt(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

function pct(part: number, total: number): string {
  if (total <= 0) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

export default function MetaAudienceExportModal({
  isOpen,
  onClose,
}: MetaAudienceExportModalProps) {
  const [exportWindow, setExportWindow] = useState<MetaExportWindow>('all');
  const [valueMode, setValueMode] = useState<MetaValueMode>('merchandise_net');
  const [previewTab, setPreviewTab] = useState<'top' | 'lowest'>('top');
  const [data, setData] = useState<MetaExportPreviewPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchPreview = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        window: exportWindow,
        valueMode,
        format: 'preview',
      });
      const res = await fetch(`/api/admin/customers/meta-export?${params.toString()}`, {
        cache: 'no-store',
      });
      const json: MetaExportPreviewPayload = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load Meta audience audit.');
      }
      setData(json);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load preview data.');
      setData(null);
    } finally {
      setIsLoading(false);
    }
  }, [exportWindow, valueMode]);

  useEffect(() => {
    if (isOpen) {
      fetchPreview();
    }
  }, [isOpen, fetchPreview]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const handleDownloadCsv = async () => {
    if (!data || data.metrics.uniqueCustomers === 0) return;
    setIsDownloading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        window: exportWindow,
        valueMode,
        format: 'csv',
      });
      const res = await fetch(`/api/admin/customers/meta-export?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Failed to download CSV. Please check your admin session.');
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] ||
        `adorous-meta-value-audience-delivered-${exportWindow}-${new Date().toISOString().slice(0, 10)}.csv`;

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'CSV download failed.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (!isOpen) return null;

  const audit = data?.audit;
  const metrics = data?.metrics;
  const inProgressExcluded = audit
    ? audit.excluded.pending +
      audit.excluded.verified +
      audit.excluded.packaging +
      audit.excluded.handed_to_courier
    : 0;
  const dataQualityExcluded = audit
    ? audit.excluded.fakePayment +
      audit.excluded.zeroOrNegativeValue +
      audit.excluded.invalidContact +
      audit.excluded.otherStatus
    : 0;

  const accountingExact = audit
    ? audit.includedDeliveredOrders + audit.totalExcludedOrders === audit.totalOrdersScanned
    : true;

  const activePreviewRows =
    previewTab === 'top' ? data?.topRows || [] : data?.lowestRows || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meta-export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl bg-[#121212] border border-gold/35 rounded-xs shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-gold/20 bg-[#171717]">
          <div className="flex items-start space-x-3">
            <div className="p-2 bg-gold/15 border border-gold/35 rounded-xs text-gold mt-0.5">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h2
                  id="meta-export-modal-title"
                  className="text-base sm:text-lg font-extrabold tracking-wide uppercase text-gold"
                >
                  Meta Value-Based Customer List (CSV)
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-xs">
                  Delivered Orders Only
                </span>
              </div>
              <p className="text-xs text-zinc-300 mt-1">
                Strictly excludes cancelled, returned (RTO), in-transit, pending, and fake-payment orders. Deduplicates repeat buyers by normalized phone to compute true Customer Lifetime Value (LTV).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-xs transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Controls Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#181818] border border-white/10 p-4 rounded-xs">
            {/* Time Window */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Order History Window
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WINDOW_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setExportWindow(opt.value)}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-xs border transition-colors cursor-pointer ${
                      exportWindow === opt.value
                        ? 'bg-gold text-ink border-gold'
                        : 'bg-[#111111] text-zinc-300 border-white/10 hover:border-gold/40 hover:text-white'
                    }`}
                    title={opt.hint}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Value Formula */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Customer Value (LTV) Formula (BDT)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setValueMode('merchandise_net')}
                  className={`text-left px-3 py-2 rounded-xs border transition-colors cursor-pointer ${
                    valueMode === 'merchandise_net'
                      ? 'bg-gold/15 border-gold text-white'
                      : 'bg-[#111111] border-white/10 text-zinc-400 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>Net Merchandise</span>
                    <span className="text-[9px] uppercase px-1.5 py-0.5 bg-gold/20 text-gold rounded-xs">
                      Best
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    Excludes shipping fees
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setValueMode('grand_total')}
                  className={`text-left px-3 py-2 rounded-xs border transition-colors cursor-pointer ${
                    valueMode === 'grand_total'
                      ? 'bg-gold/15 border-gold text-white'
                      : 'bg-[#111111] border-white/10 text-zinc-400 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold">Grand Total</div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    Includes shipping (like Pixel)
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Loading / Error State */}
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3 text-zinc-400">
              <RefreshCw className="w-6 h-6 text-gold animate-spin" />
              <p className="text-xs uppercase tracking-widest">
                Auditing orders &amp; computing verified customer LTV...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xs text-red-200 text-xs flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={fetchPreview}
                className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 rounded-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : audit && metrics ? (
            <>
              {/* Readiness Banner */}
              <div
                className={`p-3.5 rounded-xs border flex items-start space-x-3 ${
                  metrics.readiness === 'optimal'
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                    : metrics.readiness === 'growing'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : metrics.readiness === 'minimum_met'
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                    : 'bg-red-500/10 border-red-500/35 text-red-200'
                }`}
              >
                {metrics.readiness === 'optimal' || metrics.readiness === 'growing' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="text-xs leading-relaxed">
                  <div className="font-bold">
                    {metrics.readiness === 'optimal' &&
                      `Optimal Meta Seed Size (${metrics.uniqueCustomers.toLocaleString()} unique delivered customers)`}
                    {metrics.readiness === 'growing' &&
                      `Solid Meta Seed Size (${metrics.uniqueCustomers.toLocaleString()} unique delivered customers)`}
                    {metrics.readiness === 'minimum_met' &&
                      `Meta Minimum Met, Small Seed (${metrics.uniqueCustomers.toLocaleString()} unique delivered customers)`}
                    {metrics.readiness === 'below_minimum' &&
                      `Below Meta's 100-Person Minimum (${metrics.uniqueCustomers.toLocaleString()} unique delivered customers)`}
                  </div>
                  <p className="opacity-90 mt-0.5">
                    {metrics.readiness === 'optimal' &&
                      'Your delivered customer list is inside Meta’s recommended 1,000–5,000+ range for strong Value-Based Lookalike modeling.'}
                    {metrics.readiness === 'growing' &&
                      'Strong enough to test a Value-Based Lookalike Audience. Continue refreshing monthly as you grow toward 1,000+ delivered buyers.'}
                    {metrics.readiness === 'minimum_met' &&
                      'Meets Meta’s 100-customer minimum (assuming high match rate), though Meta recommends 1,000–5,000. Use as an Advantage+ Audience Suggestion rather than a strict targeting fence.'}
                    {metrics.readiness === 'below_minimum' &&
                      'Meta requires at least 100 matched people from one country to build a Lookalike. You can still download this clean file to append WhatsApp/Facebook inbox delivered orders before uploading.'}
                  </p>
                </div>
              </div>

              {/* Key LTV Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#181818] border border-gold/30 p-3.5 rounded-xs">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center justify-between">
                    <span>Unique Buyers</span>
                    <Users className="w-3.5 h-3.5 text-gold" />
                  </div>
                  <div className="text-xl font-extrabold text-white mt-1">
                    {metrics.uniqueCustomers.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {metrics.repeatCustomers} repeat ({pct(metrics.repeatCustomers, metrics.uniqueCustomers)})
                  </div>
                </div>

                <div className="bg-[#181818] border border-white/10 p-3.5 rounded-xs">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center justify-between">
                    <span>Highest LTV</span>
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="text-xl font-extrabold text-emerald-300 mt-1">
                    {formatBdt(metrics.highestValue)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    Lowest: {formatBdt(metrics.lowestValue)}
                  </div>
                </div>

                <div className="bg-[#181818] border border-white/10 p-3.5 rounded-xs">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Average LTV
                  </div>
                  <div className="text-xl font-extrabold text-gold mt-1">
                    {formatBdt(metrics.averageValue)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    Total: {formatBdt(metrics.totalValue)}
                  </div>
                </div>

                <div className="bg-[#181818] border border-white/10 p-3.5 rounded-xs">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Match Key Coverage
                  </div>
                  <div className="mt-1.5 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Phone (`880...`)</span>
                      <span className="font-bold text-white">
                        {pct(metrics.customersWithPhone, metrics.uniqueCustomers)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Name &amp; City</span>
                      <span className="font-bold text-white">
                        {pct(metrics.customersWithName, metrics.uniqueCustomers)} /{' '}
                        {pct(metrics.customersWithCity, metrics.uniqueCustomers)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Email</span>
                      <span className="font-bold text-zinc-300">
                        {pct(metrics.customersWithEmail, metrics.uniqueCustomers)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Strict Order Exclusion Audit */}
              <div className="bg-[#161616] border border-white/10 rounded-xs p-4 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center space-x-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      Order Filter Audit — 100% Accounted
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {audit.includedDeliveredOrders} included + {audit.totalExcludedOrders} excluded ={' '}
                    {audit.totalOrdersScanned} scanned{' '}
                    {accountingExact ? '✓' : '⚠'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  <div className="bg-emerald-500/10 border border-emerald-500/30 p-2.5 rounded-xs">
                    <div className="text-[10px] uppercase text-emerald-300 font-bold">
                      Included: Delivered
                    </div>
                    <div className="text-lg font-extrabold text-emerald-200 mt-0.5">
                      {audit.includedDeliveredOrders}
                    </div>
                  </div>

                  <div className="bg-[#111111] border border-red-500/20 p-2.5 rounded-xs">
                    <div className="text-[10px] uppercase text-red-300 font-semibold">
                      Excluded: Cancelled
                    </div>
                    <div className="text-lg font-bold text-zinc-200 mt-0.5">
                      {audit.excluded.cancelled}
                    </div>
                  </div>

                  <div className="bg-[#111111] border border-orange-500/20 p-2.5 rounded-xs">
                    <div className="text-[10px] uppercase text-orange-300 font-semibold">
                      Excluded: Returned
                    </div>
                    <div className="text-lg font-bold text-zinc-200 mt-0.5">
                      {audit.excluded.returned}
                    </div>
                  </div>

                  <div className="bg-[#111111] border border-white/10 p-2.5 rounded-xs">
                    <div className="text-[10px] uppercase text-zinc-400 font-semibold">
                      Excluded: Active/In-Transit
                    </div>
                    <div className="text-lg font-bold text-zinc-200 mt-0.5">
                      {inProgressExcluded}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      P:{audit.excluded.pending} V:{audit.excluded.verified} Pk:
                      {audit.excluded.packaging} C:{audit.excluded.handed_to_courier}
                    </div>
                  </div>

                  <div className="bg-[#111111] border border-white/10 p-2.5 rounded-xs">
                    <div className="text-[10px] uppercase text-zinc-400 font-semibold">
                      Excluded: Invalid/Fake
                    </div>
                    <div className="text-lg font-bold text-zinc-200 mt-0.5">
                      {dataQualityExcluded}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Fake:{audit.excluded.fakePayment} ৳0:{audit.excluded.zeroOrNegativeValue}{' '}
                      NoID:{audit.excluded.invalidContact}
                    </div>
                  </div>
                </div>
              </div>

              {/* Spot-Check Preview Table */}
              {metrics.uniqueCustomers > 0 && (
                <div className="bg-[#161616] border border-white/10 rounded-xs overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                        Pre-Upload Outlier Spot-Check (Exact CSV Format)
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Verify your highest &amp; lowest LTV rows are genuine delivered customers (no test orders).
                      </p>
                    </div>
                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('top')}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-xs cursor-pointer ${
                          previewTab === 'top'
                            ? 'bg-gold text-ink'
                            : 'bg-[#101010] text-zinc-400 hover:text-white'
                        }`}
                      >
                        Top 5 Highest LTV
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('lowest')}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-xs cursor-pointer ${
                          previewTab === 'lowest'
                            ? 'bg-gold text-ink'
                            : 'bg-[#101010] text-zinc-400 hover:text-white'
                        }`}
                      >
                        Bottom 5 Lowest LTV
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#111111] text-[10px] uppercase tracking-wider text-zinc-400 border-b border-white/10">
                        <tr>
                          <th className="px-3 py-2 font-mono">phone</th>
                          <th className="px-3 py-2 font-mono">fn</th>
                          <th className="px-3 py-2 font-mono">ln</th>
                          <th className="px-3 py-2 font-mono">ct</th>
                          <th className="px-3 py-2 font-mono">country</th>
                          <th className="px-3 py-2 font-mono text-right">value</th>
                          <th className="px-3 py-2 text-right">Orders</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono text-[11px]">
                        {activePreviewRows.map((row, idx) => (
                          <tr key={`${row.phone || row.email}-${idx}`} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2 text-zinc-200">{row.phone || '—'}</td>
                            <td className="px-3 py-2 text-zinc-300">{row.fn || '—'}</td>
                            <td className="px-3 py-2 text-zinc-300">{row.ln || '—'}</td>
                            <td className="px-3 py-2 text-zinc-300">{row.ct || '—'}</td>
                            <td className="px-3 py-2 text-zinc-400">{row.country}</td>
                            <td className="px-3 py-2 text-right font-bold text-gold">
                              {row.value}
                            </td>
                            <td className="px-3 py-2 text-right text-zinc-400">
                              {row.orderCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Upload Guide */}
              <div className="bg-[#161616] border border-gold/20 rounded-xs p-3.5 text-xs text-zinc-300 space-y-1.5">
                <div className="flex items-center space-x-2 text-gold font-bold">
                  <Info className="w-3.5 h-3.5" />
                  <span>How to Upload to Meta Ads Manager</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-zinc-300 leading-relaxed">
                  <li>
                    Open <strong>Meta Ads Manager → Audiences → Create Audience → Custom Audience → Customer list</strong>.
                  </li>
                  <li>
                    Select <strong>&ldquo;Yes&rdquo;</strong> when asked if your list includes a column for <strong>Customer value</strong>.
                  </li>
                  <li>
                    Upload the downloaded CSV. All columns (<code className="text-gold">email, phone, fn, ln, ct, country, value</code>) auto-map cleanly — confirm <code className="text-gold">value</code> is mapped to <strong>Customer value</strong> (all amounts are uniform BDT, plain numbers without symbols).
                  </li>
                  <li>
                    Once uploaded, click <strong>Create Lookalike Audience</strong> from this Customer List (and refresh monthly).
                  </li>
                </ol>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#171717] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center space-x-2 text-[11px] text-zinc-400">
            <Sparkles className="w-3.5 h-3.5 text-gold shrink-0" />
            <span>
              Headers: <code className="text-zinc-200">email,phone,fn,ln,ct,country,value</code> (UTF-8, no BOM)
            </span>
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-[#222222] hover:bg-[#2A2A2A] border border-white/10 rounded-xs transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={isLoading || isDownloading || !metrics || metrics.uniqueCustomers === 0}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-gold hover:bg-gold-light text-ink font-extrabold text-xs uppercase tracking-wider rounded-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isDownloading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                {isDownloading
                  ? 'Exporting...'
                  : `Download CSV (${metrics?.uniqueCustomers ?? 0} Buyers)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
