import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyAdminSession } from '@/lib/adminAuth';
import {
  buildMetaValueBasedCustomerList,
  getWindowCutoffDate,
  MetaExportWindow,
  MetaValueMode,
} from '@/lib/metaCustomerList';

export const dynamic = 'force-dynamic';

const VALID_WINDOWS = new Set<MetaExportWindow>(['all', '365d', '180d', '90d', '60d']);
const VALID_VALUE_MODES = new Set<MetaValueMode>(['merchandise_net', 'grand_total']);

export async function GET(req: NextRequest) {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401 }
    );
  }

  try {
    const searchParams = req.nextUrl.searchParams;
    const rawWindow = (searchParams.get('window') || 'all') as MetaExportWindow;
    const rawValueMode = (searchParams.get('valueMode') || 'merchandise_net') as MetaValueMode;
    const format = (searchParams.get('format') || 'preview').toLowerCase();

    const exportWindow: MetaExportWindow = VALID_WINDOWS.has(rawWindow) ? rawWindow : 'all';
    const valueMode: MetaValueMode = VALID_VALUE_MODES.has(rawValueMode)
      ? rawValueMode
      : 'merchandise_net';

    const cutoffDate = getWindowCutoffDate(exportWindow);

    // Fetch ALL orders in the chosen window (including pending, returned, cancelled, etc.)
    // so the audit report accounts for 100% of orders and proves strictly only delivered orders enter the CSV.
    const orders = await prisma.order.findMany({
      where: cutoffDate
        ? {
            createdAt: {
              gte: cutoffDate,
            },
          }
        : undefined,
      select: {
        orderId: true,
        status: true,
        paymentStatus: true,
        grandTotal: true,
        shippingFee: true,
        createdAt: true,
        customer: {
          select: {
            fullName: true,
            phone: true,
            email: true,
            district: true,
          },
        },
        customerUser: {
          select: {
            fullName: true,
            phone: true,
            email: true,
            district: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const result = buildMetaValueBasedCustomerList(orders, {
      window: exportWindow,
      valueMode,
    });

    if (format === 'csv') {
      const dateStamp = new Date().toISOString().slice(0, 10);
      const modeTag = valueMode === 'merchandise_net' ? 'net' : 'grandtotal';
      const filename = `adorous-meta-value-audience-delivered-${exportWindow}-${modeTag}-${dateStamp}.csv`;

      return new NextResponse(result.csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store, max-age=0',
          'X-Meta-Export-Unique-Customers': String(result.metrics.uniqueCustomers),
          'X-Meta-Export-Delivered-Orders': String(result.audit.includedDeliveredOrders),
        },
      });
    }

    // Preview / Audit response (returns top 5 highest-LTV and bottom 5 lowest-LTV rows for outlier review)
    const topRows = result.rows.slice(0, 5);
    const lowestRows =
      result.rows.length > 5
        ? result.rows.slice(-5).reverse()
        : [...result.rows].reverse();

    return NextResponse.json(
      {
        success: true,
        audit: result.audit,
        metrics: result.metrics,
        topRows,
        lowestRows,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('[GET /api/admin/customers/meta-export] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate Meta Value-Based Customer List.' },
      { status: 500 }
    );
  }
}
