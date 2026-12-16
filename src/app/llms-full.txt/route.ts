import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { PRODUCTS, CATEGORIES } from '@/data/catalogue';
import { STORE_CONFIG } from '@/lib/storeConfig';
import { resolveCanonicalProductPricing, isProductAvailable } from '@/lib/productPricing';

export const revalidate = 3600;

interface ManifestProduct {
  name: string;
  slug: string;
  category: string;
  categoryLabel?: string | null;
  tagline?: string | null;
  description?: string | null;
  price: number;
  originalPrice?: number | null;
  inStock?: boolean | null;
  stockQty?: number | null;
  piecesIncluded?: Array<string | { text: string }>;
  sizes?: unknown;
  colorways?: Array<string | { name?: string; colorName?: string }>;
}

export async function GET() {
  const BASE_URL = STORE_CONFIG.siteUrl;

  let products: ManifestProduct[] = [];
  try {
    const dbProducts = await prisma.product.findMany({
      where: { isHidden: false },
      include: {
        piecesIncluded: true,
        details: true,
        colorways: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    products = dbProducts && dbProducts.length > 0
      ? dbProducts
      : PRODUCTS.filter((p) => !p.isHidden);
  } catch (error) {
    console.warn('[/llms-full.txt] Database query failed, using static catalogue fallback:', error);
    products = PRODUCTS.filter((p) => !p.isHidden);
  }

  const formattedProducts = products
    .map((p, index) => {
      const directUrl = `${BASE_URL}/${p.category}/${p.slug}`;
      const { sellingPrice, comparePrice } = resolveCanonicalProductPricing(p);
      const discountText = comparePrice ? ` (Original: ৳${comparePrice})` : '';
      const stockStatus = isProductAvailable(p) ? 'In Stock' : 'Out of Stock';

      let pieces = '';
      if (Array.isArray(p.piecesIncluded) && p.piecesIncluded.length > 0) {
        const pieceItems = p.piecesIncluded
          .map((piece) => (typeof piece === 'string' ? piece : piece.text))
          .filter(Boolean)
          .join(', ');
        if (pieceItems) pieces = `\n  - **Included Pieces**: ${pieceItems}`;
      }

      let sizes = '';
      if (Array.isArray(p.sizes) && p.sizes.length > 0) {
        sizes = `\n  - **Available Sizes**: ${p.sizes.join(', ')}`;
      } else if (p.category === 'churi') {
        sizes = `\n  - **Available Sizes**: 2-4 (57mm), 2-6 (60mm), 2-8 (64mm)`;
      }

      let colorways = '';
      if (Array.isArray(p.colorways) && p.colorways.length > 0) {
        const names = p.colorways
          .map((c) => (typeof c === 'string' ? c : c.name || c.colorName))
          .filter(Boolean);
        if (names.length > 0) {
          colorways = `\n  - **Colorways**: ${names.join(', ')}`;
        }
      }

      const description = p.description || p.tagline || 'Curated boutique piece from Adorous Fashion.';

      return `### ${index + 1}. ${p.name}
- **Category**: ${p.categoryLabel || p.category}
- **Price**: ৳${sellingPrice} BDT${discountText}
- **Availability**: ${stockStatus}
- **Direct Product Link**: ${directUrl}
- **Overview**: ${description}${pieces}${sizes}${colorways}`;
    })
    .join('\n\n');

  const manifest = `# ${STORE_CONFIG.brandName} — Complete Product Catalogue & Operational Knowledge Base

> ${STORE_CONFIG.description}

---

## 1. Visual Policy (Still-Life Photography Only)
- ${STORE_CONFIG.brandName} uses **still-life product photography only** across the entire website — no human models, faces, or human figures.

---

## 2. Nationwide Delivery & Payment Terms (Bangladesh)
- **Cash on Delivery (COD)**: Available across ${STORE_CONFIG.delivery.coverage} with zero mandatory advance payment.
- **Dhaka Metro & Greater Dhaka**: ৳${STORE_CONFIG.delivery.dhakaFee} flat fee · **${STORE_CONFIG.delivery.dhakaDays}**.
- **Outside Dhaka (All 63 Remaining Districts)**: ৳${STORE_CONFIG.delivery.outsideDhakaFee} flat fee · **${STORE_CONFIG.delivery.outsideDhakaDays}**.
- **Free Delivery**: Orders of **৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()} and above** qualify for complimentary nationwide delivery.
- **Courier Partners**: ${STORE_CONFIG.delivery.couriers.join(', ')}.
- **WhatsApp Order Verification**: Every order receives personal WhatsApp confirmation (${STORE_CONFIG.contact.phoneDisplay}) before dispatch.
- **Accepted Payment Methods**: ${STORE_CONFIG.payments.accepted.join(', ')}.

---

## 3. 7-Day Exchange & Product Warranty
- **7-Day Exchange**: ${STORE_CONFIG.exchange.summary}
- **Jewelry, Churi & Earrings Warranty**: ${STORE_CONFIG.warranty.jewelryChuriEarrings}
- **Ladies' Bags Guarantee**: ${STORE_CONFIG.warranty.bags}
- **Lifestyle & More**: ${STORE_CONFIG.warranty.more}
- **Support Contact**: WhatsApp ${STORE_CONFIG.contact.phoneDisplay} or ${STORE_CONFIG.contact.email}.

---

## 4. Churi (Bangle) Sizing Guide
Traditional bangle sizing is measured around the **hand knuckles** (with thumb and little finger pinched together), not the wrist:

| Size (BD / Indian) | Inner Diameter | Hand Knuckle Circumference | Fit Profile |
|---|---|---|---|
| **2-4** | 2.25" (5.7 cm / 57 mm) | 7.0" – 7.5" (17.8 – 19.0 cm) | Petite / slender hands |
| **2-6** | 2.375" (6.0 cm / 60 mm) | 7.5" – 8.0" (19.0 – 20.3 cm) | Standard Bangladeshi hand (~70% of buyers) |
| **2-8** | 2.50" (6.4 cm / 64 mm) | 8.0" – 8.5" (20.3 – 21.6 cm) | Wider knuckles / relaxed fit |

---

## 5. Active Product Catalogue (${products.length} Products)

${formattedProducts}

---

## 6. Curated Category Collections
${CATEGORIES.map((cat) => `- **[${cat.name}](${BASE_URL}/${cat.slug})**: ${cat.blurb}`).join('\n')}
- **[Shop Full Catalogue](${BASE_URL}/shop)**: Complete storefront catalogue with filters.
- **[Official Pricing Desk](${BASE_URL}/pricing)**: SSR itemized pricing table.
- **[Festive Lookbook 2026](${BASE_URL}/lookbook)**: Curated still-life styling pairings.

---

## 7. Direct Contacts
- **WhatsApp**: [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl})
- **Phone**: [${STORE_CONFIG.contact.phoneE164}](tel:${STORE_CONFIG.contact.phoneE164})
- **Email**: [${STORE_CONFIG.contact.email}](mailto:${STORE_CONFIG.contact.email})
- **Location**: ${STORE_CONFIG.location.fullDisplay}
- **Hours**: ${STORE_CONFIG.contact.hours}

---

## 8. Machine-Readable Endpoints
- **llms.txt**: ${BASE_URL}/llms.txt
- **llms-full.txt**: ${BASE_URL}/llms-full.txt
- **MCP Server Card**: ${BASE_URL}/.well-known/mcp/server-card.json
- **MCP Endpoint**: ${BASE_URL}/api/mcp
- **Google Merchant Feed**: ${BASE_URL}/api/catalog/google
- **Meta Catalogue Feed**: ${BASE_URL}/api/catalog/meta
- **Public Products JSON**: ${BASE_URL}/api/products
- **XML Sitemap**: ${BASE_URL}/sitemap.xml
- **Robots Directives**: ${BASE_URL}/robots.txt
`;

  return new NextResponse(manifest, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
