import { NextResponse } from 'next/server';
import { STORE_CONFIG } from '@/lib/storeConfig';

export const dynamic = 'force-static';

const SITE = STORE_CONFIG.siteUrl;

const llmsTxtContent = `# ${STORE_CONFIG.brandName}

> ${STORE_CONFIG.brandName} (${SITE}) is an online boutique in ${STORE_CONFIG.location.display} offering fine jewelry sets, churi bangles, PU leather and woven ladies' bags, earrings, and lifestyle items. Nationwide Cash on Delivery (COD) across ${STORE_CONFIG.delivery.coverage} with personal WhatsApp order confirmation.

## Core Collections
- [Jewelry Sets](${SITE}/jewelry): 5-piece fine jewelry gift box sets and 2-piece necklace-earring duos.
- [Churi (Bangles)](${SITE}/churi): Silk thread bangle sets and festive churi stacks in sizes 2-4 (57mm), 2-6 (60mm), and 2-8 (64mm).
- [Ladies' Bags](${SITE}/bags): Structured PU leather satchels, woven tweed handbags, and everyday commuter totes.
- [Earrings](${SITE}/earrings): Kashmiri-inspired jhumkas and filigree bell earrings with hypoallergenic finishes.
- [Lifestyle & More](${SITE}/more): Compact UV-protective folding umbrellas and ambient bedside lamps.
- [Shop Full Catalogue](${SITE}/shop): Complete product catalogue with live stock status and pricing.
- [Official Pricing & Catalogue](${SITE}/pricing): Itemized prices in Bangladeshi Taka (৳ BDT).
- [Festive Lookbook 2026](${SITE}/lookbook): Curated still-life styling pairings.

## Customer Care & Operations
- [Delivery & Payment Terms](${SITE}/delivery-payment): Nationwide Cash on Delivery (COD) across all 64 districts, plus bKash and Nagad. Dhaka: ${STORE_CONFIG.delivery.dhakaDays} (৳${STORE_CONFIG.delivery.dhakaFee}); Outside Dhaka: ${STORE_CONFIG.delivery.outsideDhakaDays} (৳${STORE_CONFIG.delivery.outsideDhakaFee}); Free delivery on ৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()}+.
- [Returns & Exchange Policy](${SITE}/returns-exchange): 7-day size and style exchange (unworn, original packaging); 6-month warranty on jewelry, churi & earrings; 1-year quality guarantee on bags.
- [Churi Sizing Guide](${SITE}/size-fit): Home measurement guide for sizes 2-4, 2-6, and 2-8.
- [Frequently Asked Questions](${SITE}/faq): Answers on COD, parcel inspection, shipping, exchange steps, and jewelry care.
- [About the Boutique](${SITE}/about): Rajshahi boutique overview, still-life-only photography standard, and quality policies.
- [Contact Studio](${SITE}/contact): WhatsApp (${STORE_CONFIG.contact.phoneDisplay}), phone, and email (${STORE_CONFIG.contact.email}).
- [Terms of Service](${SITE}/terms): Ordering terms, warranty, and sales agreement.
- [Privacy Policy](${SITE}/privacy): Customer data protection and privacy standards.

## Machine-Readable Resources
- [Full Knowledge Base & Product Manifest](${SITE}/llms-full.txt): Complete product catalogue, sizing, and shipping terms.
- [Sitemap](${SITE}/sitemap.xml): Canonical XML sitemap of indexable pages and products.
- [MCP Server Card](${SITE}/.well-known/mcp/server-card.json): SEP-1649 Model Context Protocol server capabilities.
- [Robots Configuration](${SITE}/robots.txt): Crawler directives with Content-Signal declared.
`;

export function GET() {
  return new NextResponse(llmsTxtContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=86400',
    },
  });
}
