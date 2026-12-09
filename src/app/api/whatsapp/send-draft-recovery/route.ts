import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsAppDraftRecovery } from '@/lib/whatsapp';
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
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';

    if (!sessionId || sessionId.length > 128) {
      return NextResponse.json(
        { success: false, error: 'Valid sessionId string parameter is required' },
        { status: 400 }
      );
    }

    const result = await sendWhatsAppDraftRecovery(sessionId);
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('[API send-draft-recovery] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to send draft recovery message' },
      { status: 500 }
    );
  }
}
