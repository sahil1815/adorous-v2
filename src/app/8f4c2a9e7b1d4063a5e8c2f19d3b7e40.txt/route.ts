import { NextResponse } from 'next/server';
import { INDEXNOW_KEY } from '@/lib/indexNow';

export const dynamic = 'force-static';

export function GET() {
  return new NextResponse(INDEXNOW_KEY, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=86400',
    },
  });
}
