import { NextResponse } from 'next/server';
import { getServerBuildId } from '@/lib/buildId';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      buildId: getServerBuildId(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, max-age=0, must-revalidate',
      },
    }
  );
}
