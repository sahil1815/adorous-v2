import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyAdminSession } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      {
        status: 401,
        headers: { 'Cache-Control': 'no-store, private' },
      }
    );
  }

  const rawDbUrl = process.env.DATABASE_URL || '';
  const rawPooledUrl = process.env.DATABASE_URL_POOLED || '';

  const diagnostics: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    env: {
      hasDatabaseUrl: Boolean(rawDbUrl),
      hasDatabaseUrlPooled: Boolean(rawPooledUrl),
    },
    tests: {},
  };

  const tests: Record<string, unknown> = {};

  try {
    const start = Date.now();
    await prisma.$queryRaw`SELECT 1 as connected`;
    tests.rawQuery = {
      success: true,
      durationMs: Date.now() - start,
    };
  } catch (err: unknown) {
    tests.rawQuery = {
      success: false,
      errorCode: (err as { code?: string })?.code || 'DB_CONNECT_ERROR',
    };
  }

  try {
    const [ordersCount, productsCount, paymentSettings] = await Promise.all([
      prisma.order.count(),
      prisma.product.count(),
      prisma.paymentSettings.findUnique({ where: { id: 'default' } }),
    ]);

    tests.data = {
      success: true,
      ordersCount,
      productsCount,
      hasPaymentSettings: Boolean(paymentSettings),
    };
  } catch (err: unknown) {
    tests.data = {
      success: false,
      errorCode: (err as { code?: string })?.code || 'DB_QUERY_ERROR',
    };
  }

  diagnostics.tests = tests;

  return NextResponse.json(diagnostics, {
    status: 200,
    headers: { 'Cache-Control': 'no-store, private' },
  });
}
