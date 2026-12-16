import { NextResponse } from 'next/server';
import { buildProductFeedXml } from '@/lib/productFeed';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
  const xmlContent = await buildProductFeedXml();

  return new NextResponse(xmlContent, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
