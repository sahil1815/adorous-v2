import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsAppOrderVerification } from '@/lib/whatsapp';
import { verifyAdminSession } from '@/lib/adminAuth';

export async function POST(req: NextRequest) {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';

    if (!orderId || orderId.length > 64) {
      return NextResponse.json(
        { success: false, error: 'Valid orderId string parameter is required' },
        { status: 400 }
      );
    }

    const result = await sendWhatsAppOrderVerification(orderId);
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('[API send-order-verification] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to send order verification message' },
      { status: 500 }
    );
  }
}
