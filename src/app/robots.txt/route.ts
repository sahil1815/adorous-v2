import { NextResponse } from 'next/server';
import { STORE_CONFIG } from '@/lib/storeConfig';

export const dynamic = 'force-static';

const robotsTxtContent = `User-Agent: *
Allow: /
Allow: /api/mcp
Allow: /api/products
Allow: /api/catalog/
Allow: /api/media/
Allow: /.well-known/mcp/
Disallow: /api/admin/
Disallow: /admin
Disallow: /admin/*
Disallow: /preview/
Disallow: /preview/*
Disallow: /review/
Disallow: /review/*

User-Agent: Googlebot
Allow: /
Disallow: /admin
Disallow: /admin/*
Disallow: /api/admin/
Disallow: /preview/
Disallow: /review/

User-Agent: Bingbot
Allow: /
Disallow: /admin
Disallow: /admin/*
Disallow: /api/admin/
Disallow: /preview/
Disallow: /review/

User-Agent: OAI-SearchBot
Allow: /
Disallow: /admin
Disallow: /admin/*
Disallow: /api/admin/
Disallow: /preview/
Disallow: /review/

User-Agent: Claude-SearchBot
Allow: /
Disallow: /admin
Disallow: /admin/*
Disallow: /api/admin/
Disallow: /preview/
Disallow: /review/

User-Agent: PerplexityBot
Allow: /
Disallow: /admin
Disallow: /admin/*
Disallow: /api/admin/
Disallow: /preview/
Disallow: /review/

User-Agent: GPTBot
Disallow: /

User-Agent: ClaudeBot
Disallow: /

User-Agent: Google-Extended
Disallow: /

User-Agent: CCBot
Disallow: /

User-Agent: Bytespider
Disallow: /

User-Agent: meta-externalagent
Disallow: /

Content-Signal: search=yes, ai-train=no

Sitemap: ${STORE_CONFIG.siteUrl}/sitemap.xml
`;

export function GET() {
  return new NextResponse(robotsTxtContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=86400',
    },
  });
}
