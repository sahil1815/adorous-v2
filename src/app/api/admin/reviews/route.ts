import { NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/adminAuth';
import { getAdminReviews, moderateReviewAction } from '@/app/actions/reviewActions';
import { ReviewStatus } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  const res = await getAdminReviews();
  return NextResponse.json(res, {
    headers: { 'Cache-Control': 'no-store, private' },
  });
}

export async function PATCH(req: Request) {
  const session = await verifyAdminSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Admin authentication required.' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const reviewId = typeof body?.reviewId === 'string' ? body.reviewId.trim() : '';
    const status = body?.status as ReviewStatus;
    const moderationNote = typeof body?.moderationNote === 'string' ? body.moderationNote : undefined;

    if (!reviewId) {
      return NextResponse.json({ success: false, error: 'reviewId is required' }, { status: 400 });
    }

    const res = await moderateReviewAction(reviewId, status, moderationNote);
    return NextResponse.json(res, { status: res.success ? 200 : 400 });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
  }
}
