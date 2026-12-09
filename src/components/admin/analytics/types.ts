export type DatePreset = '7d' | '30d' | '90d' | 'all' | 'custom';

export interface DateRangeConfig {
  preset: DatePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface MetricDelta {
  current: number;
  previous: number;
  percentChange: number | null; // null if previous is 0 (no prior baseline)
  trend: 'up' | 'down' | 'neutral';
  unit?: '%' | 'pp'; // relative percent change vs percentage-point difference
}

export interface KpiMetric {
  value: number;
  formattedValue: string;
  delta?: MetricDelta;
  sparkline: number[];
  label: string;
  sublabel: string;
  tooltip?: string;
  isInverseGood?: boolean; // e.g. lower revenue lost or lower return rate is good
}

export interface FunnelStep {
  id: string;
  label: string;
  statusKey: string;
  count: number;
  value: number;
  percentOfTotal: number;
  conversionFromPrev?: number;
  color: string;
  bgTint: string;
  borderColor: string;
}

export interface OperationalRates {
  returnRate: number | null;          // null if 0 completed (delivered + returned)
  cancelRate: number;
  deliverySuccessRate: number | null; // null if 0 completed (delivered + returned)
  returnedCount: number;
  cancelledCount: number;
  deliveredCount: number;
  completedCount: number;             // delivered + returned
  activePipelineCount: number;        // pending + verified + packaging + handed_to_courier
  totalOrders: number;
  // Share of total orders (guaranteed to sum to 100%)
  deliveredShareOfTotal: number;
  activeShareOfTotal: number;
  returnedShareOfTotal: number;
  cancelledShareOfTotal: number;
  deltaReturnRate?: MetricDelta;
  deltaCancelRate?: MetricDelta;
  deltaSuccessRate?: MetricDelta;
}

export interface TrendDataPoint {
  date: string;
  fullDate: string;
  netRevenue: number;
  grossRevenue: number;
  ordersCount: number;      // valid (non-cancelled, non-returned) orders matching netRevenue
  totalOrdersCount: number; // all logged orders including cancelled & returned
  deliveredRevenue: number;
  prevRevenue?: number;
  prevOrdersCount?: number;
}

export interface ProductPerformance {
  id: string;
  name: string;
  category: string;
  featuredImage: string;
  unitsSold: number;
  revenue: number;        // realized net merchandise revenue (post-discount, excl. shipping)
  ordersCount: number;    // unique valid orders containing this product
  shareOfRevenue: number; // % share of total net merchandise revenue
  avgUnitPrice: number;   // average realized unit price
}

export interface CategoryDemand {
  name: string;
  categoryKey: string;
  units: number;
  revenue: number;    // realized net merchandise revenue
  percentage: number; // % share of total net merchandise revenue (sums to 100%)
}

export interface CouponImpact {
  totalOrdersWithCoupon: number;
  totalDiscountGiven: number;     // promo + online payment discounts on valid orders
  storeMarkdownGiven: number;     // catalog sale markdowns tracked separately
  aovWithCoupon: number;
  aovWithoutCoupon: number;
  couponAdoptionRate: number;     // % of valid orders using a promo/online concession
  topCoupons: {
    code: string;
    usageCount: number;
    discountGiven: number;
  }[];
}

export interface RegionalDemand {
  insideDhakaCount: number;       // valid orders
  insideDhakaRevenue: number;     // valid order net revenue
  outsideDhakaCount: number;      // valid orders
  outsideDhakaRevenue: number;    // valid order net revenue
  unspecifiedCount: number;       // valid orders with blank/missing district
  unspecifiedRevenue: number;
  topDistricts: {
    district: string;
    ordersCount: number;          // valid orders
    revenue: number;              // valid order net revenue
    deliveredCount: number;
    returnedCount: number;
    returnRate: number | null;    // null if 0 completed courier deliveries
  }[];
}

export interface CustomerLoyalty {
  uniqueCustomersCount: number;   // unique normalized phones in valid period orders
  newCustomersCount: number;      // unique first-time patrons
  repeatCustomersCount: number;   // unique repeat patrons (>1 lifetime valid orders)
  repeatOrdersCount: number;      // valid orders placed by repeat patrons in period
  repeatRate: number;             // repeatCustomersCount / uniqueCustomersCount * 100
  newCustomersRevenue: number;
  repeatCustomersRevenue: number;
  repeatRevenueShare: number;     // repeatCustomersRevenue / currentNetRevenue * 100
}

export interface CourierPerformance {
  courierName: string;
  totalAssigned: number;          // dispatched parcels = delivered + inTransit + returned
  delivered: number;
  inTransit: number;              // handed_to_courier only (excludes packaging)
  returned: number;
  successRate: number | null;     // null if delivered + returned === 0
  totalCodValue: number;
}
