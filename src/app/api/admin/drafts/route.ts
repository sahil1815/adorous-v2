import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyAdminSession } from '@/lib/adminAuth';
import { convertDraftCheckoutToOrderAction } from '@/app/actions/draftActions';
import {
  reconcileConvertedDraftCheckouts,
  reconcileConvertedDraftSignIns,
} from '@/lib/draftConversion';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401 }
    );
  }

  try {
    // Automatically reconcile any abandoned drafts whose customer already placed an official order / registered
    const [reconciledCheckouts, reconciledSignIns] = await Promise.all([
      reconcileConvertedDraftCheckouts(),
      reconcileConvertedDraftSignIns(),
    ]);

    const rawCheckouts = await prisma.draftCheckout.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    const checkouts = rawCheckouts.map((d) => {
      let parsedItems = [];
      try {
        parsedItems = JSON.parse(d.cartItemsJson || '[]');
      } catch {
        parsedItems = [];
      }

      return {
        id: d.id,
        sessionId: d.sessionId,
        customerUserId: d.customerUserId,
        fullName: d.fullName || 'Anonymous Visitor',
        phone: d.phone || '',
        email: d.email || '',
        address: d.address || '',
        district: d.district || '',
        giftNote: d.giftNote || '',
        paymentMethod: d.paymentMethod || 'Cash on Delivery',
        transactionId: d.transactionId || undefined,
        onlineDiscountAmount: d.onlineDiscountAmount || undefined,
        cartItems: parsedItems,
        subtotal: Math.round(d.subtotal),
        shippingFee: Math.round(d.shippingFee),
        discountAmount: d.discountAmount !== null && d.discountAmount !== undefined ? Math.round(d.discountAmount) : undefined,
        couponCode: d.couponCode,
        grandTotal: Math.round(d.grandTotal),
        status: d.status,
        convertedOrderId: d.convertedOrderId,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      };
    });

    const rawSignIns = await prisma.draftSignIn.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    const signins = rawSignIns.map((s) => ({
      id: s.id,
      sessionId: s.sessionId,
      type: s.type,
      fullName: s.fullName || '',
      phone: s.phone || '',
      email: s.email || '',
      district: s.district || '',
      address: s.address || '',
      status: s.status,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    return NextResponse.json({
      success: true,
      checkouts,
      signins,
      reconciledCheckouts,
      reconciledSignIns,
    });
  } catch (error: any) {
    console.error('[/api/admin/drafts GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch drafts', checkouts: [], signins: [] },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'deleteCheckout') {
      await prisma.draftCheckout.delete({ where: { id: body.id } });
      return NextResponse.json({ success: true });
    }

    if (action === 'deleteSignIn') {
      await prisma.draftSignIn.delete({ where: { id: body.id } });
      return NextResponse.json({ success: true });
    }

    if (action === 'updateCheckoutStatus') {
      await prisma.draftCheckout.update({
        where: { id: body.id },
        data: {
          status: body.status,
          ...(body.status === 'abandoned' ? { convertedOrderId: null } : {}),
        },
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'updateSignInStatus') {
      await prisma.draftSignIn.update({
        where: { id: body.id },
        data: { status: body.status },
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'convertCheckout') {
      const result = await convertDraftCheckoutToOrderAction(body.id, body.options);
      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Failed to convert draft checkout' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        success: true,
        orderId: result.orderId,
        alreadyConverted: 'alreadyConverted' in result ? result.alreadyConverted : false,
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[/api/admin/drafts POST] Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
