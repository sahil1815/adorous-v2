import { NextResponse } from 'next/server';
import { getAllApprovedReviews, getApprovedProductReviews } from '@/app/actions/reviewActions';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get('productId')?.trim();

    const reviews = productId
      ? await getApprovedProductReviews(productId)
      : await getAllApprovedReviews();

    return NextResponse.json(
      {
        success: true,
        count: reviews.length,
        reviews,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch {
    return NextResponse.json({ success: true, count: 0, reviews: [] }, { status: 200 });
  }
}
