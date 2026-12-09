'use client';

import { useMemo } from 'react';
import { AdminOrder } from '@/context/OrdersContext';
import { BANGLADESH_DISTRICTS } from '@/data/districts';
import {
  DateRangeConfig,
  KpiMetric,
  MetricDelta,
  FunnelStep,
  OperationalRates,
  TrendDataPoint,
  ProductPerformance,
  CategoryDemand,
  CouponImpact,
  RegionalDemand,
  CustomerLoyalty,
  CourierPerformance,
} from './types';
import { formatPrice } from '@/lib/formatPrice';

function calculateDelta(current: number, previous: number): MetricDelta {
  if (previous === 0) {
    return {
      current,
      previous,
      percentChange: current === 0 ? 0 : null,
      trend: current > 0 ? 'up' : 'neutral',
      unit: '%',
    };
  }
  const pct = Math.round(((current - previous) / previous) * 1000) / 10;
  return {
    current,
    previous,
    percentChange: Math.abs(pct),
    trend: pct > 0 ? 'up' : pct < 0 ? 'down' : 'neutral',
    unit: '%',
  };
}

function calculatePointDelta(
  currentRate: number | null,
  previousRate: number | null
): MetricDelta | undefined {
  if (currentRate === null || previousRate === null) return undefined;
  const diff = Math.round((currentRate - previousRate) * 10) / 10;
  return {
    current: currentRate,
    previous: previousRate,
    percentChange: Math.abs(diff),
    trend: diff > 0 ? 'up' : diff < 0 ? 'down' : 'neutral',
    unit: 'pp',
  };
}

function formatSignedDelta(delta?: MetricDelta): string {
  if (!delta || delta.percentChange === null) return 'N/A';
  const sign = delta.trend === 'up' ? '+' : delta.trend === 'down' ? '-' : '';
  const suffix = delta.unit === 'pp' ? ' pp' : '%';
  return `${sign}${delta.percentChange}${suffix}`;
}

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function normalizePhone(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // Normalize Bangladesh mobile variants (+8801..., 8801..., 1...) to 01XXXXXXXXX
  if (digits.length === 13 && digits.startsWith('8801')) {
    return digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('1')) {
    return `0${digits}`;
  }
  return digits;
}

function normalizeDistrict(raw?: string | null): {
  canonical: string;
  zone: 'inside' | 'outside' | 'unspecified';
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { canonical: 'Unspecified', zone: 'unspecified' };
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('dhaka')) {
    return { canonical: 'Dhaka (Metro & Greater)', zone: 'inside' };
  }

  // Exact or canonical match against Bangladesh 64-district list
  const matched = BANGLADESH_DISTRICTS.find((d) => {
    const dLower = d.name.toLowerCase();
    const baseName = dLower.split('(')[0].trim();
    const altMatch = dLower.match(/\(([^)]+)\)/);
    const altName = altMatch ? altMatch[1].trim() : '';
    return (
      dLower === lower ||
      baseName === lower ||
      (altName !== '' && altName === lower) ||
      lower.includes(baseName) ||
      (altName !== '' && lower.includes(altName))
    );
  });

  if (matched) {
    return {
      canonical: matched.name,
      zone: matched.isDhakaMetro ? 'inside' : 'outside',
    };
  }

  // Fallback: preserve words with clean Title Case
  const titled = trimmed.replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { canonical: titled, zone: 'outside' };
}

function formatCategoryLabel(raw?: string | null): string {
  const clean = (raw || '').toLowerCase().trim();
  if (!clean) return 'Uncategorized';
  if (clean === 'jewelry') return 'Fashion Jewelry';
  if (clean === 'churi') return 'Churi & Bangles';
  if (clean === 'earrings') return 'Earrings & Jhumkas';
  if (clean === 'bags') return 'Clutches & Bags';
  if (clean === 'umbrellas') return 'Loom Umbrellas';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function useAnalyticsData(
  allOrders: AdminOrder[],
  config: DateRangeConfig,
  compareWithPrevious: boolean = true
) {
  return useMemo(() => {
    // 1. Establish start and end date boundaries in local calendar time
    const now = new Date();
    let start = new Date(now);
    let end = new Date(now);

    if (config.preset === '7d') {
      start.setDate(now.getDate() - 6);
    } else if (config.preset === '30d') {
      start.setDate(now.getDate() - 29);
    } else if (config.preset === '90d') {
      start.setDate(now.getDate() - 89);
    } else if (config.preset === 'all') {
      if (allOrders.length > 0) {
        const sortedDates = allOrders
          .map((o) => new Date(o.createdAt).getTime())
          .filter((t) => !isNaN(t))
          .sort((a, b) => a - b);
        if (sortedDates.length > 0) {
          start = new Date(sortedDates[0]);
          end = new Date(sortedDates[sortedDates.length - 1]);
        } else {
          start.setDate(now.getDate() - 29);
        }
      } else {
        start.setDate(now.getDate() - 29);
      }
    } else if (config.preset === 'custom') {
      const parsedStart = parseLocalDate(config.startDate);
      const parsedEnd = parseLocalDate(config.endDate);
      if (parsedStart) start = parsedStart;
      if (parsedEnd) end = parsedEnd;
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }
    }

    // Set start to midnight and end to end-of-day
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    const periodDurationMs = Math.max(1, end.getTime() - start.getTime());

    // Comparison is meaningless for All Time (always 0 prior records)
    const effectiveCompare = compareWithPrevious && config.preset !== 'all';

    // Previous comparison period (exact calendar-day length)
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - periodDurationMs);
    prevStart.setHours(0, 0, 0, 0);

    // 2. Filter orders into Current & Previous periods
    const currentOrders = allOrders.filter((o) => {
      const orderDate = new Date(o.createdAt);
      return orderDate >= start && orderDate <= end;
    });

    const previousOrders = effectiveCompare
      ? allOrders.filter((o) => {
          const orderDate = new Date(o.createdAt);
          return orderDate >= prevStart && orderDate <= prevEnd;
        })
      : [];

    // Core accounting predicates (mutually exclusive & exhaustive)
    const isOrderLost = (o: AdminOrder) =>
      o.status === 'cancelled' || o.status === 'returned' || o.paymentStatus === 'fake';
    const isOrderValid = (o: AdminOrder) => !isOrderLost(o);

    const getOrderCodAmount = (o: AdminOrder): number => {
      if (typeof o.codAmount === 'number' && !isNaN(o.codAmount)) {
        return Math.max(0, o.codAmount);
      }
      const pm = (o.paymentMethod || '').toLowerCase();
      if (pm.includes('online') || pm.includes('bkash') || pm.includes('nagad')) {
        return 0;
      }
      return Math.max(0, o.grandTotal || 0);
    };

    const getOrderNetMerchandise = (o: AdminOrder): number =>
      Math.max(0, (o.grandTotal || 0) - (o.shippingFee || 0));

    const getNetRevenue = (ords: AdminOrder[]) =>
      ords.filter(isOrderValid).reduce((acc, o) => acc + (o.grandTotal || 0), 0);

    const getDeliveredRevenue = (ords: AdminOrder[]) =>
      ords
        .filter((o) => o.status === 'delivered' && o.paymentStatus !== 'fake')
        .reduce((acc, o) => acc + (o.grandTotal || 0), 0);

    const getDeliveredMerchandise = (ords: AdminOrder[]) =>
      ords
        .filter((o) => o.status === 'delivered' && o.paymentStatus !== 'fake')
        .reduce((acc, o) => acc + getOrderNetMerchandise(o), 0);

    // Actual COD receivable in transit or packing (excludes prepaid online orders)
    const getInTransitCodRevenue = (ords: AdminOrder[]) =>
      ords
        .filter(
          (o) =>
            (o.status === 'handed_to_courier' || o.status === 'packaging') &&
            o.paymentStatus !== 'fake'
        )
        .reduce((acc, o) => acc + getOrderCodAmount(o), 0);

    const getLostRevenue = (ords: AdminOrder[]) =>
      ords.filter(isOrderLost).reduce((acc, o) => acc + (o.grandTotal || 0), 0);

    const getAov = (ords: AdminOrder[]) => {
      const valid = ords.filter(isOrderValid);
      if (valid.length === 0) return 0;
      return Math.round(getNetRevenue(ords) / valid.length);
    };

    const validCurrentOrders = currentOrders.filter(isOrderValid);

    // Current & previous headline figures
    const currentNetRevenue = getNetRevenue(currentOrders);
    const prevNetRevenue = getNetRevenue(previousOrders);

    const currentDeliveredRevenue = getDeliveredRevenue(currentOrders);
    const prevDeliveredRevenue = getDeliveredRevenue(previousOrders);
    const currentDeliveredMerchandise = getDeliveredMerchandise(currentOrders);

    const currentInTransitRevenue = getInTransitCodRevenue(currentOrders);
    const prevInTransitRevenue = getInTransitCodRevenue(previousOrders);

    const currentAov = getAov(currentOrders);
    const prevAov = getAov(previousOrders);

    const currentLostRevenue = getLostRevenue(currentOrders);
    const prevLostRevenue = getLostRevenue(previousOrders);

    const currentGrossRevenue = currentOrders.reduce((acc, o) => acc + (o.grandTotal || 0), 0);

    // 3. Generate Sparkline points for each KPI (7 slices of current period)
    const numSparkPoints = 7;
    const sliceDuration = periodDurationMs / numSparkPoints;

    const sparklines = {
      netRevenue: [] as number[],
      delivered: [] as number[],
      inTransit: [] as number[],
      aov: [] as number[],
      lost: [] as number[],
    };

    for (let i = 0; i < numSparkPoints; i++) {
      const sliceStart = new Date(start.getTime() + i * sliceDuration);
      const sliceEnd = new Date(start.getTime() + (i + 1) * sliceDuration);
      const isLastSlice = i === numSparkPoints - 1;
      const sliceOrders = currentOrders.filter((o) => {
        const d = new Date(o.createdAt);
        return isLastSlice ? d >= sliceStart && d <= sliceEnd : d >= sliceStart && d < sliceEnd;
      });

      sparklines.netRevenue.push(getNetRevenue(sliceOrders));
      sparklines.delivered.push(getDeliveredRevenue(sliceOrders));
      sparklines.inTransit.push(getInTransitCodRevenue(sliceOrders));
      sparklines.aov.push(getAov(sliceOrders));
      sparklines.lost.push(getLostRevenue(sliceOrders));
    }

    // 4. Order Funnel Calculations (Returned orders DID pass Verified, Packaging & Courier stages)
    const totalCurrentOrders = currentOrders.length;
    const verifiedOrders = currentOrders.filter(
      (o) =>
        o.status === 'verified' ||
        o.status === 'packaging' ||
        o.status === 'handed_to_courier' ||
        o.status === 'delivered' ||
        o.status === 'returned'
    );
    const packagingOrders = currentOrders.filter(
      (o) =>
        o.status === 'packaging' ||
        o.status === 'handed_to_courier' ||
        o.status === 'delivered' ||
        o.status === 'returned'
    );
    const courierOrders = currentOrders.filter(
      (o) =>
        o.status === 'handed_to_courier' ||
        o.status === 'delivered' ||
        o.status === 'returned'
    );
    const deliveredOrders = currentOrders.filter(
      (o) => o.status === 'delivered' && o.paymentStatus !== 'fake'
    );
    const returnedOrders = currentOrders.filter((o) => o.status === 'returned');
    const cancelledOrders = currentOrders.filter(
      (o) => o.status === 'cancelled' || (o.paymentStatus === 'fake' && o.status !== 'returned')
    );
    const activePipelineOrders = currentOrders.filter(
      (o) =>
        isOrderValid(o) &&
        o.status !== 'delivered'
    );

    // 5. Five Key Financial KPI Metrics
    const kpiMetrics: {
      netRevenue: KpiMetric;
      delivered: KpiMetric;
      inTransit: KpiMetric;
      aov: KpiMetric;
      lostRevenue: KpiMetric;
    } = {
      netRevenue: {
        value: currentNetRevenue,
        formattedValue: `৳${formatPrice(currentNetRevenue)}`,
        delta: effectiveCompare ? calculateDelta(currentNetRevenue, prevNetRevenue) : undefined,
        sparkline: sparklines.netRevenue,
        label: 'Net Pipeline Revenue',
        sublabel: `${validCurrentOrders.length} valid orders · excl. RTO & cancels`,
        tooltip:
          'Active realizable pipeline (grand total including shipping) across delivered, in transit, packaging, verified, and pending orders. Excludes cancelled, returned, and fake orders.',
      },
      delivered: {
        value: currentDeliveredRevenue,
        formattedValue: `৳${formatPrice(currentDeliveredRevenue)}`,
        delta: effectiveCompare
          ? calculateDelta(currentDeliveredRevenue, prevDeliveredRevenue)
          : undefined,
        sparkline: sparklines.delivered,
        label: 'Delivered Revenue',
        sublabel: `${deliveredOrders.length} delivered · ৳${formatPrice(currentDeliveredMerchandise)} net goods`,
        tooltip:
          'Total grand total of delivered orders (COD + online paid). Sublabel shows pure merchandise revenue excluding shipping fees.',
      },
      inTransit: {
        value: currentInTransitRevenue,
        formattedValue: `৳${formatPrice(currentInTransitRevenue)}`,
        delta: effectiveCompare
          ? calculateDelta(currentInTransitRevenue, prevInTransitRevenue)
          : undefined,
        sparkline: sparklines.inTransit,
        label: 'COD Receivable in Transit',
        sublabel: 'Uncollected COD in transit & packing',
        tooltip:
          'Cash-on-Delivery receivable awaiting collection on parcels in packing or with couriers. Already-paid bKash/Nagad orders are excluded.',
      },
      aov: {
        value: currentAov,
        formattedValue: `৳${formatPrice(currentAov)}`,
        delta: effectiveCompare ? calculateDelta(currentAov, prevAov) : undefined,
        sparkline: sparklines.aov,
        label: 'Average Order Value (AOV)',
        sublabel: `Across ${validCurrentOrders.length} valid orders`,
        tooltip:
          'Average grand total per valid (non-cancelled, non-returned) order in this window.',
      },
      lostRevenue: {
        value: currentLostRevenue,
        formattedValue: `৳${formatPrice(currentLostRevenue)}`,
        delta: effectiveCompare ? calculateDelta(currentLostRevenue, prevLostRevenue) : undefined,
        sparkline: sparklines.lost,
        label: 'Revenue Lost (RTO & Cancels)',
        sublabel: `${returnedOrders.length} RTO · ${cancelledOrders.length} cancelled`,
        tooltip:
          'Gross order value lost to customer cancellations, fake transactions, and courier RTO returns.',
        isInverseGood: true,
      },
    };

    const funnelSteps: FunnelStep[] = [
      {
        id: 'placed',
        label: '1. Placed / Logged',
        statusKey: 'all',
        count: totalCurrentOrders,
        value: currentGrossRevenue,
        percentOfTotal: totalCurrentOrders > 0 ? 100 : 0,
        color: '#C6A96E',
        bgTint: 'bg-gold/10',
        borderColor: 'border-gold/30',
      },
      {
        id: 'verified',
        label: '2. Phone Verified',
        statusKey: 'verified',
        count: verifiedOrders.length,
        value: verifiedOrders.reduce((s, o) => s + (o.grandTotal || 0), 0),
        percentOfTotal:
          totalCurrentOrders > 0
            ? Math.round((verifiedOrders.length / totalCurrentOrders) * 100)
            : 0,
        conversionFromPrev:
          totalCurrentOrders > 0
            ? Math.round((verifiedOrders.length / totalCurrentOrders) * 100)
            : 0,
        color: '#E4D2A8',
        bgTint: 'bg-amber-950/20',
        borderColor: 'border-amber-500/30',
      },
      {
        id: 'packaging',
        label: '3. Handcrafted & Packed',
        statusKey: 'packaging',
        count: packagingOrders.length,
        value: packagingOrders.reduce((s, o) => s + (o.grandTotal || 0), 0),
        percentOfTotal:
          totalCurrentOrders > 0
            ? Math.round((packagingOrders.length / totalCurrentOrders) * 100)
            : 0,
        conversionFromPrev:
          verifiedOrders.length > 0
            ? Math.round((packagingOrders.length / verifiedOrders.length) * 100)
            : 0,
        color: '#c084fc',
        bgTint: 'bg-purple-950/20',
        borderColor: 'border-purple-500/30',
      },
      {
        id: 'dispatched',
        label: '4. Dispatched with Courier',
        statusKey: 'handed_to_courier',
        count: courierOrders.length,
        value: courierOrders.reduce((s, o) => s + (o.grandTotal || 0), 0),
        percentOfTotal:
          totalCurrentOrders > 0
            ? Math.round((courierOrders.length / totalCurrentOrders) * 100)
            : 0,
        conversionFromPrev:
          packagingOrders.length > 0
            ? Math.round((courierOrders.length / packagingOrders.length) * 100)
            : 0,
        color: '#38bdf8',
        bgTint: 'bg-sky-950/20',
        borderColor: 'border-sky-500/30',
      },
      {
        id: 'delivered',
        label: '5. Delivered & Remitted',
        statusKey: 'delivered',
        count: deliveredOrders.length,
        value: currentDeliveredRevenue,
        percentOfTotal:
          totalCurrentOrders > 0
            ? Math.round((deliveredOrders.length / totalCurrentOrders) * 100)
            : 0,
        conversionFromPrev:
          courierOrders.length > 0
            ? Math.round((deliveredOrders.length / courierOrders.length) * 100)
            : 0,
        color: '#10b981',
        bgTint: 'bg-emerald-950/20',
        borderColor: 'border-emerald-500/30',
      },
    ];

    // 6. Operational Health Rates (using true denominators & percentage-point deltas)
    const completedOrReturned = deliveredOrders.length + returnedOrders.length;
    const returnRate =
      completedOrReturned > 0
        ? Math.round((returnedOrders.length / completedOrReturned) * 1000) / 10
        : null;

    const cancelRate =
      totalCurrentOrders > 0
        ? Math.round((cancelledOrders.length / totalCurrentOrders) * 1000) / 10
        : 0;

    const deliverySuccessRate =
      completedOrReturned > 0
        ? Math.round((deliveredOrders.length / completedOrReturned) * 1000) / 10
        : null;

    // 100%-normalized shares of total placed orders for the visual breakdown bar
    const deliveredShareOfTotal =
      totalCurrentOrders > 0
        ? Math.round((deliveredOrders.length / totalCurrentOrders) * 1000) / 10
        : 0;
    const activeShareOfTotal =
      totalCurrentOrders > 0
        ? Math.round((activePipelineOrders.length / totalCurrentOrders) * 1000) / 10
        : 0;
    const returnedShareOfTotal =
      totalCurrentOrders > 0
        ? Math.round((returnedOrders.length / totalCurrentOrders) * 1000) / 10
        : 0;
    const cancelledShareOfTotal =
      totalCurrentOrders > 0
        ? Math.round((cancelledOrders.length / totalCurrentOrders) * 1000) / 10
        : 0;

    // Previous operational rates (only computed when prior period has real base volume)
    const prevDelivered = previousOrders.filter(
      (o) => o.status === 'delivered' && o.paymentStatus !== 'fake'
    ).length;
    const prevReturned = previousOrders.filter((o) => o.status === 'returned').length;
    const prevCancelled = previousOrders.filter(
      (o) => o.status === 'cancelled' || (o.paymentStatus === 'fake' && o.status !== 'returned')
    ).length;
    const prevCompleted = prevDelivered + prevReturned;

    const prevReturnRate =
      prevCompleted > 0 ? Math.round((prevReturned / prevCompleted) * 1000) / 10 : null;
    const prevCancelRate =
      previousOrders.length > 0
        ? Math.round((prevCancelled / previousOrders.length) * 1000) / 10
        : null;
    const prevSuccessRate =
      prevCompleted > 0 ? Math.round((prevDelivered / prevCompleted) * 1000) / 10 : null;

    const operationalRates: OperationalRates = {
      returnRate,
      cancelRate,
      deliverySuccessRate,
      returnedCount: returnedOrders.length,
      cancelledCount: cancelledOrders.length,
      deliveredCount: deliveredOrders.length,
      completedCount: completedOrReturned,
      activePipelineCount: activePipelineOrders.length,
      totalOrders: totalCurrentOrders,
      deliveredShareOfTotal,
      activeShareOfTotal,
      returnedShareOfTotal,
      cancelledShareOfTotal,
      deltaReturnRate: effectiveCompare
        ? calculatePointDelta(returnRate, prevReturnRate)
        : undefined,
      deltaCancelRate: effectiveCompare
        ? calculatePointDelta(cancelRate, prevCancelRate)
        : undefined,
      deltaSuccessRate: effectiveCompare
        ? calculatePointDelta(deliverySuccessRate, prevSuccessRate)
        : undefined,
    };

    // 7. Time-series Revenue Trend Chart Data
    const dayMap: Record<
      string,
      {
        date: string;
        fullDate: string;
        netRevenue: number;
        grossRevenue: number;
        ordersCount: number;
        totalOrdersCount: number;
        deliveredRevenue: number;
      }
    > = {};

    const cursor = new Date(start);
    while (cursor <= end) {
      const key = formatDateKey(cursor);
      const label = cursor.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dayMap[key] = {
        date: label,
        fullDate: key,
        netRevenue: 0,
        grossRevenue: 0,
        ordersCount: 0,
        totalOrdersCount: 0,
        deliveredRevenue: 0,
      };
      cursor.setDate(cursor.getDate() + 1);
    }

    currentOrders.forEach((o) => {
      const key = formatDateKey(new Date(o.createdAt));
      if (dayMap[key]) {
        dayMap[key].totalOrdersCount += 1;
        dayMap[key].grossRevenue += o.grandTotal || 0;
        if (isOrderValid(o)) {
          dayMap[key].ordersCount += 1;
          dayMap[key].netRevenue += o.grandTotal || 0;
        }
        if (o.status === 'delivered' && o.paymentStatus !== 'fake') {
          dayMap[key].deliveredRevenue += o.grandTotal || 0;
        }
      }
    });

    // Align previous period by local calendar day offset (DST-safe via setDate)
    const prevDayBuckets: Record<string, { revenue: number; orders: number }> = {};
    if (effectiveCompare && previousOrders.length > 0) {
      previousOrders.forEach((po) => {
        const key = formatDateKey(new Date(po.createdAt));
        if (!prevDayBuckets[key]) {
          prevDayBuckets[key] = { revenue: 0, orders: 0 };
        }
        if (isOrderValid(po)) {
          prevDayBuckets[key].revenue += po.grandTotal || 0;
          prevDayBuckets[key].orders += 1;
        }
      });
    }

    const sortedDayKeys = Object.keys(dayMap).sort();
    const trendData: TrendDataPoint[] = sortedDayKeys.map((k, idx) => {
      const item = dayMap[k];
      let prevRev = 0;
      let prevOrders = 0;

      if (effectiveCompare && previousOrders.length > 0) {
        const targetPrevDay = new Date(prevStart);
        targetPrevDay.setDate(prevStart.getDate() + idx);
        const prevKey = formatDateKey(targetPrevDay);
        const matched = prevDayBuckets[prevKey];
        if (matched) {
          prevRev = matched.revenue;
          prevOrders = matched.orders;
        }
      }

      return {
        ...item,
        prevRevenue: prevRev,
        prevOrdersCount: prevOrders,
      };
    });

    // 8 & 9. Product Intelligence & Category Demand
    // Allocate each valid order's REALIZED net merchandise revenue (grandTotal - shippingFee)
    // proportionally across its line items so product & category shares always sum to 100.0%.
    const productStatsMap: Record<
      string,
      {
        id: string;
        name: string;
        category: string;
        featuredImage: string;
        unitsSold: number;
        revenueExact: number;
        orderIds: Set<string>;
      }
    > = {};

    const categoryMap: Record<string, { units: number; revenueExact: number }> = {};
    let totalNetMerchandiseRevenue = 0;

    validCurrentOrders.forEach((order) => {
      const items = order.items || [];
      if (items.length === 0) return;

      const orderNetMerch = getOrderNetMerchandise(order);
      const orderGrossItems = items.reduce(
        (sum, it) => sum + Math.max(0, it.product?.price || 0) * Math.max(1, it.quantity || 1),
        0
      );
      const totalOrderUnits = items.reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0);

      totalNetMerchandiseRevenue += orderNetMerch;

      items.forEach((item) => {
        const qty = Math.max(1, item.quantity || 1);
        const itemGross = Math.max(0, item.product?.price || 0) * qty;

        const itemNetRevenue =
          orderGrossItems > 0
            ? (itemGross / orderGrossItems) * orderNetMerch
            : totalOrderUnits > 0
            ? (qty / totalOrderUnits) * orderNetMerch
            : 0;

        // Avoid collapsing distinct deleted/unlinked products into a single 'unknown' bucket
        const rawProdId = (item.product?.id || '').trim();
        const rawProdName = (item.product?.name || 'Unnamed Piece').trim();
        const prodKey =
          rawProdId && rawProdId !== 'unknown'
            ? rawProdId
            : `name:${rawProdName.toLowerCase()}`;

        const categoryLabel = formatCategoryLabel(item.product?.category);

        if (!productStatsMap[prodKey]) {
          productStatsMap[prodKey] = {
            id: prodKey,
            name: rawProdName,
            category: categoryLabel,
            featuredImage: item.product?.featuredImage || '',
            unitsSold: 0,
            revenueExact: 0,
            orderIds: new Set<string>(),
          };
        }
        productStatsMap[prodKey].unitsSold += qty;
        productStatsMap[prodKey].revenueExact += itemNetRevenue;
        productStatsMap[prodKey].orderIds.add(order.orderId);

        if (!categoryMap[categoryLabel]) {
          categoryMap[categoryLabel] = { units: 0, revenueExact: 0 };
        }
        categoryMap[categoryLabel].units += qty;
        categoryMap[categoryLabel].revenueExact += itemNetRevenue;
      });
    });

    // Return full product list so the UI can accurately slice top 6 by EITHER revenue OR units sold
    const topProducts: ProductPerformance[] = Object.values(productStatsMap)
      .map((p) => {
        const roundedRev = Math.round(p.revenueExact);
        return {
          id: p.id,
          name: p.name,
          category: p.category,
          featuredImage: p.featuredImage,
          unitsSold: p.unitsSold,
          revenue: roundedRev,
          ordersCount: p.orderIds.size,
          shareOfRevenue:
            totalNetMerchandiseRevenue > 0
              ? Math.round((p.revenueExact / totalNetMerchandiseRevenue) * 1000) / 10
              : 0,
          avgUnitPrice: p.unitsSold > 0 ? Math.round(p.revenueExact / p.unitsSold) : 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const categoriesDemand: CategoryDemand[] = Object.entries(categoryMap)
      .map(([name, data]) => ({
        name,
        categoryKey: name.toLowerCase(),
        units: data.units,
        revenue: Math.round(data.revenueExact),
        percentage:
          totalNetMerchandiseRevenue > 0
            ? Math.round((data.revenueExact / totalNetMerchandiseRevenue) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // 10. Promotional Vouchers & Discount Absorption (Valid orders only; separates catalog STORE_DISCOUNT)
    let totalDiscountGiven = 0;
    let storeMarkdownGiven = 0;
    const ordersWithCoupons: AdminOrder[] = [];
    const ordersWithoutCoupons: AdminOrder[] = [];
    const couponCodeMap: Record<string, { usageCount: number; discountGiven: number }> = {};

    validCurrentOrders.forEach((o) => {
      const rawCode = (o.couponCode || '').trim().toUpperCase();
      const isStoreMarkdownOnly = rawCode === 'STORE_DISCOUNT';
      const orderDisc = Math.max(0, o.discountAmount || 0);
      const onlineDisc = Math.max(0, o.onlineDiscountAmount || 0);

      if (isStoreMarkdownOnly) {
        storeMarkdownGiven += orderDisc;
      }

      const hasPromoVoucher =
        (rawCode !== '' && !isStoreMarkdownOnly) ||
        (!isStoreMarkdownOnly && orderDisc > 0) ||
        onlineDisc > 0;

      if (hasPromoVoucher) {
        ordersWithCoupons.push(o);

        if (!isStoreMarkdownOnly && (rawCode !== '' || orderDisc > 0)) {
          const codeKey = rawCode || 'MANUAL_DISCOUNT';
          if (!couponCodeMap[codeKey]) {
            couponCodeMap[codeKey] = { usageCount: 0, discountGiven: 0 };
          }
          couponCodeMap[codeKey].usageCount += 1;
          couponCodeMap[codeKey].discountGiven += orderDisc;
          totalDiscountGiven += orderDisc;
        }

        if (onlineDisc > 0) {
          const onlineKey = 'ONLINE_PAY';
          if (!couponCodeMap[onlineKey]) {
            couponCodeMap[onlineKey] = { usageCount: 0, discountGiven: 0 };
          }
          couponCodeMap[onlineKey].usageCount += 1;
          couponCodeMap[onlineKey].discountGiven += onlineDisc;
          totalDiscountGiven += onlineDisc;
        }
      } else {
        ordersWithoutCoupons.push(o);
      }
    });

    const topCoupons = Object.entries(couponCodeMap)
      .map(([code, d]) => ({
        code,
        usageCount: d.usageCount,
        discountGiven: Math.round(d.discountGiven),
      }))
      .sort((a, b) => b.usageCount - a.usageCount);

    const aovWithCoupon =
      ordersWithCoupons.length > 0
        ? Math.round(
            ordersWithCoupons.reduce((s, o) => s + (o.grandTotal || 0), 0) /
              ordersWithCoupons.length
          )
        : 0;

    const aovWithoutCoupon =
      ordersWithoutCoupons.length > 0
        ? Math.round(
            ordersWithoutCoupons.reduce((s, o) => s + (o.grandTotal || 0), 0) /
              ordersWithoutCoupons.length
          )
        : 0;

    const couponImpact: CouponImpact = {
      totalOrdersWithCoupon: ordersWithCoupons.length,
      totalDiscountGiven: Math.round(totalDiscountGiven),
      storeMarkdownGiven: Math.round(storeMarkdownGiven),
      aovWithCoupon,
      aovWithoutCoupon,
      couponAdoptionRate:
        validCurrentOrders.length > 0
          ? Math.round((ordersWithCoupons.length / validCurrentOrders.length) * 1000) / 10
          : 0,
      topCoupons,
    };

    // 11. Regional Demand (Valid orders for revenue & order counts; completed deliveries for district RTO %)
    let insideDhakaCount = 0;
    let insideDhakaRevenue = 0;
    let outsideDhakaCount = 0;
    let outsideDhakaRevenue = 0;
    let unspecifiedCount = 0;
    let unspecifiedRevenue = 0;

    const districtMap: Record<
      string,
      { ordersCount: number; revenue: number; deliveredCount: number; returnedCount: number }
    > = {};

    currentOrders.forEach((o) => {
      const { canonical, zone } = normalizeDistrict(o.customer?.district);

      if (!districtMap[canonical]) {
        districtMap[canonical] = {
          ordersCount: 0,
          revenue: 0,
          deliveredCount: 0,
          returnedCount: 0,
        };
      }

      if (isOrderValid(o)) {
        if (zone === 'inside') {
          insideDhakaCount += 1;
          insideDhakaRevenue += o.grandTotal || 0;
        } else if (zone === 'outside') {
          outsideDhakaCount += 1;
          outsideDhakaRevenue += o.grandTotal || 0;
        } else {
          unspecifiedCount += 1;
          unspecifiedRevenue += o.grandTotal || 0;
        }

        districtMap[canonical].ordersCount += 1;
        districtMap[canonical].revenue += o.grandTotal || 0;
      }

      if (o.status === 'delivered' && o.paymentStatus !== 'fake') {
        districtMap[canonical].deliveredCount += 1;
      }
      if (o.status === 'returned') {
        districtMap[canonical].returnedCount += 1;
      }
    });

    const topDistricts = Object.entries(districtMap)
      .filter(([, data]) => data.ordersCount > 0 || data.returnedCount > 0)
      .map(([district, data]) => {
        const completed = data.deliveredCount + data.returnedCount;
        const distReturnRate =
          completed > 0 ? Math.round((data.returnedCount / completed) * 1000) / 10 : null;
        return {
          district,
          ordersCount: data.ordersCount,
          revenue: data.revenue,
          deliveredCount: data.deliveredCount,
          returnedCount: data.returnedCount,
          returnRate: distReturnRate,
        };
      })
      .sort((a, b) => b.ordersCount - a.ordersCount || b.revenue - a.revenue)
      .slice(0, 8);

    const regionalDemand: RegionalDemand = {
      insideDhakaCount,
      insideDhakaRevenue,
      outsideDhakaCount,
      outsideDhakaRevenue,
      unspecifiedCount,
      unspecifiedRevenue,
      topDistricts,
    };

    // 12. Customer Loyalty & Retention (Normalized phones, valid lifetime orders, unique repeat patrons)
    const phoneLifetimeValidOrders = new Map<string, number>();
    allOrders.filter(isOrderValid).forEach((o) => {
      const phone = normalizePhone(o.customer?.phone);
      if (phone) {
        phoneLifetimeValidOrders.set(phone, (phoneLifetimeValidOrders.get(phone) || 0) + 1);
      }
    });

    const uniquePhonesInPeriod = new Set<string>();
    const repeatPhonesInPeriod = new Set<string>();
    let repeatOrdersCount = 0;
    let repeatCustomersRevenue = 0;
    let newCustomersRevenue = 0;

    validCurrentOrders.forEach((o) => {
      const phone = normalizePhone(o.customer?.phone);
      if (!phone) return;
      uniquePhonesInPeriod.add(phone);
      const totalLifetimeOrders = phoneLifetimeValidOrders.get(phone) || 1;
      if (totalLifetimeOrders > 1) {
        repeatPhonesInPeriod.add(phone);
        repeatOrdersCount += 1;
        repeatCustomersRevenue += o.grandTotal || 0;
      } else {
        newCustomersRevenue += o.grandTotal || 0;
      }
    });

    const uniqueCustomersCount = uniquePhonesInPeriod.size;
    const repeatCustomersCount = repeatPhonesInPeriod.size;
    const newCustomersCount = Math.max(0, uniqueCustomersCount - repeatCustomersCount);

    const repeatRate =
      uniqueCustomersCount > 0
        ? Math.round((repeatCustomersCount / uniqueCustomersCount) * 1000) / 10
        : 0;
    const repeatRevenueShare =
      currentNetRevenue > 0
        ? Math.round((repeatCustomersRevenue / currentNetRevenue) * 1000) / 10
        : 0;

    const customerLoyalty: CustomerLoyalty = {
      uniqueCustomersCount,
      newCustomersCount,
      repeatCustomersCount,
      repeatOrdersCount,
      repeatRate,
      newCustomersRevenue,
      repeatCustomersRevenue,
      repeatRevenueShare,
    };

    // 13. Courier Partner Logistics Comparison
    // Strictly includes dispatched/completed courier parcels so Delivered + In Transit + RTO === Assigned
    const courierMap: Record<
      string,
      {
        totalAssigned: number;
        delivered: number;
        inTransit: number;
        returned: number;
        totalCodValue: number;
      }
    > = {};

    currentOrders.forEach((o) => {
      const isCourierDispatched =
        o.status === 'handed_to_courier' ||
        o.status === 'delivered' ||
        o.status === 'returned';
      if (!isCourierDispatched) return;

      const partner = (o.courierPartner || '').trim() || 'Unassigned / Other';
      if (!courierMap[partner]) {
        courierMap[partner] = {
          totalAssigned: 0,
          delivered: 0,
          inTransit: 0,
          returned: 0,
          totalCodValue: 0,
        };
      }
      courierMap[partner].totalAssigned += 1;
      courierMap[partner].totalCodValue += getOrderCodAmount(o);
      if (o.status === 'delivered') courierMap[partner].delivered += 1;
      if (o.status === 'handed_to_courier') courierMap[partner].inTransit += 1;
      if (o.status === 'returned') courierMap[partner].returned += 1;
    });

    const courierPerformance: CourierPerformance[] = Object.entries(courierMap)
      .map(([courierName, data]) => {
        const completed = data.delivered + data.returned;
        const successRate =
          completed > 0 ? Math.round((data.delivered / completed) * 1000) / 10 : null;
        return {
          courierName,
          totalAssigned: data.totalAssigned,
          delivered: data.delivered,
          inTransit: data.inTransit,
          returned: data.returned,
          successRate,
          totalCodValue: data.totalCodValue,
        };
      })
      .sort((a, b) => b.totalAssigned - a.totalAssigned);

    // 14. CSV Export Generator (signed variance %, Blob + UTF-8 BOM for clean Excel Taka rendering)
    const generateCsvData = () => {
      const rows: string[][] = [
        ['ADOROUS LUXURY ATELIER — PERFORMANCE & CASH FLOW AUDIT'],
        ['Generated Local Time', new Date().toLocaleString('en-US')],
        ['Period Preset', config.preset.toUpperCase()],
        ['Range', `${formatDateKey(start)} to ${formatDateKey(end)}`],
        [''],
        ['FINANCIAL HEADLINES', 'CURRENT PERIOD', 'PREVIOUS PERIOD', 'VARIANCE'],
        [
          'Net Pipeline Revenue',
          `৳${currentNetRevenue}`,
          effectiveCompare ? `৳${prevNetRevenue}` : 'N/A',
          formatSignedDelta(kpiMetrics.netRevenue.delta),
        ],
        [
          'Delivered Revenue',
          `৳${currentDeliveredRevenue}`,
          effectiveCompare ? `৳${prevDeliveredRevenue}` : 'N/A',
          formatSignedDelta(kpiMetrics.delivered.delta),
        ],
        [
          'Delivered Merchandise (Excl. Shipping)',
          `৳${currentDeliveredMerchandise}`,
          '—',
          '—',
        ],
        [
          'COD Receivable in Transit',
          `৳${currentInTransitRevenue}`,
          effectiveCompare ? `৳${prevInTransitRevenue}` : 'N/A',
          formatSignedDelta(kpiMetrics.inTransit.delta),
        ],
        [
          'Average Order Value (AOV)',
          `৳${currentAov}`,
          effectiveCompare ? `৳${prevAov}` : 'N/A',
          formatSignedDelta(kpiMetrics.aov.delta),
        ],
        [
          'Revenue Lost (RTO + Cancels)',
          `৳${currentLostRevenue}`,
          effectiveCompare ? `৳${prevLostRevenue}` : 'N/A',
          formatSignedDelta(kpiMetrics.lostRevenue.delta),
        ],
        [''],
        ['OPERATIONAL EFFICIENCY', 'VALUE'],
        ['Total Orders Logged', `${totalCurrentOrders}`],
        ['Valid Orders', `${validCurrentOrders.length}`],
        ['Delivered Parcels', `${deliveredOrders.length}`],
        ['Returned Parcels (RTO)', `${returnedOrders.length}`],
        ['Cancelled Orders', `${cancelledOrders.length}`],
        ['Return Rate (RTO %)', returnRate !== null ? `${returnRate}%` : 'N/A'],
        ['Cancellation Rate', `${cancelRate}%`],
        [
          'Delivery Success Rate',
          deliverySuccessRate !== null ? `${deliverySuccessRate}%` : 'N/A',
        ],
        [''],
        ['TOP SELLING PRODUCTS (NET REALIZED)', 'UNITS SOLD', 'NET REVENUE (BDT)', 'SHARE %'],
        ...topProducts.slice(0, 10).map((p) => [
          p.name,
          `${p.unitsSold}`,
          `৳${p.revenue}`,
          `${p.shareOfRevenue}%`,
        ]),
        [''],
        ['CATEGORY CONTRIBUTION (NET REALIZED)', 'UNITS SOLD', 'NET REVENUE (BDT)', 'SHARE %'],
        ...categoriesDemand.map((c) => [
          c.name,
          `${c.units}`,
          `৳${c.revenue}`,
          `${c.percentage}%`,
        ]),
        [''],
        ['REGIONAL & DISTRICT DEMAND (VALID ORDERS)', 'VALID ORDERS', 'NET REVENUE (BDT)', 'RTO %'],
        ...topDistricts.map((d) => [
          d.district,
          `${d.ordersCount}`,
          `৳${d.revenue}`,
          d.returnRate !== null ? `${d.returnRate}%` : 'N/A',
        ]),
        [''],
        ['COURIER PARTNERS (DISPATCHED)', 'DISPATCHED', 'DELIVERED', 'IN TRANSIT', 'RETURNED', 'SUCCESS %'],
        ...courierPerformance.map((c) => [
          c.courierName,
          `${c.totalAssigned}`,
          `${c.delivered}`,
          `${c.inTransit}`,
          `${c.returned}`,
          c.successRate !== null ? `${c.successRate}%` : 'N/A',
        ]),
      ];

      const csvString =
        '\uFEFF' +
        rows
          .map((row) =>
            row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
          )
          .join('\n');

      const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Adorous_Analytics_${formatDateKey(start)}_to_${formatDateKey(end)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    };

    return {
      dateRange: { start, end, prevStart, prevEnd },
      effectiveCompare,
      currentOrdersCount: totalCurrentOrders,
      kpiMetrics,
      funnelSteps,
      operationalRates,
      trendData,
      topProducts,
      categoriesDemand,
      couponImpact,
      regionalDemand,
      customerLoyalty,
      courierPerformance,
      generateCsvData,
    };
  }, [allOrders, config, compareWithPrevious]);
}
