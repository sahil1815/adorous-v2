import { NextResponse } from 'next/server';
import { PRODUCTS } from '@/data/catalogue';
import { prisma } from '@/lib/db';
import { resolveCanonicalProductPricing, isProductAvailable } from '@/lib/productPricing';
import { STORE_CONFIG } from '@/lib/storeConfig';

export const dynamic = 'force-dynamic';

interface McpCatalogItem {
  id: string;
  name: string;
  slug: string;
  category: string;
  categoryLabel: string;
  tagline: string;
  description: string;
  price: number;
  originalPrice: number | null;
  inStock: boolean;
  stockQty: number | null;
  details: string[];
  piecesIncluded: string[];
  colorways: Array<{ name: string; inStock: boolean }>;
  sizes: unknown;
}

function normalizeMcpItem(p: {
  id: string;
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
  details?: Array<string | { text: string }>;
  piecesIncluded?: Array<string | { text: string }>;
  colorways?: Array<{ name: string; inStock?: boolean }>;
  sizes?: unknown;
}): McpCatalogItem {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    category: p.category,
    categoryLabel: p.categoryLabel || p.category,
    tagline: p.tagline || '',
    description: p.description || '',
    price: p.price,
    originalPrice: p.originalPrice ?? null,
    inStock: p.inStock ?? true,
    stockQty: p.stockQty ?? null,
    details: Array.isArray(p.details)
      ? p.details.map((d) => (typeof d === 'string' ? d : d.text))
      : [],
    piecesIncluded: Array.isArray(p.piecesIncluded)
      ? p.piecesIncluded.map((pi) => (typeof pi === 'string' ? pi : pi.text))
      : [],
    colorways: (p.colorways || []).map((c) => ({
      name: c.name,
      inStock: c.inStock ?? true,
    })),
    sizes: p.sizes ?? [],
  };
}

async function loadPublicCatalog(): Promise<McpCatalogItem[]> {
  try {
    const dbProducts = await prisma.product.findMany({
      where: { isHidden: false },
      include: {
        colorways: true,
        details: true,
        piecesIncluded: true,
      },
      orderBy: [{ featuredRank: 'asc' }, { createdAt: 'asc' }],
    });
    if (dbProducts && dbProducts.length > 0) {
      return dbProducts.map(normalizeMcpItem);
    }
  } catch (err) {
    console.warn('[/api/mcp] DB query failed, falling back to static catalogue:', err);
  }
  return PRODUCTS.filter((p) => !p.isHidden).map(normalizeMcpItem);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    server: 'adorous-fashion-mcp-server',
    version: '1.0.0',
    capabilities: ['tools'],
    endpoint: `${STORE_CONFIG.siteUrl}/api/mcp`,
  }, {
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { id, method, params } = body;

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'application/json',
    };

    if (method === 'initialize') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'adorous-fashion-mcp-server', version: '1.0.0' },
        },
      }, { headers: corsHeaders });
    }

    if (method === 'ping') {
      return NextResponse.json({ jsonrpc: '2.0', id, result: {} }, { headers: corsHeaders });
    }

    if (method === 'tools/list') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            {
              name: 'search_products',
              description: 'Search the Adorous Fashion product catalogue for jewelry suites, bags, churi bangles, and earrings.',
              inputSchema: {
                type: 'object',
                properties: {
                  query: { type: 'string', description: 'Search term for jewelry, bag styles, colors, or materials' },
                  category: { type: 'string', enum: ['all', 'jewelry', 'bags', 'churi', 'earrings', 'more'], description: 'Category filter' },
                  maxPrice: { type: 'number', description: 'Maximum price limit in Bangladeshi Taka (৳ BDT)' },
                },
              },
            },
            {
              name: 'get_product_details',
              description: 'Retrieve complete specifications, colorways, in-stock status, and pricing for a product slug.',
              inputSchema: {
                type: 'object',
                properties: {
                  slug: { type: 'string', description: 'Product slug identifier' },
                },
                required: ['slug'],
              },
            },
            {
              name: 'calculate_delivery',
              description: 'Calculate Cash on Delivery (COD) shipping fees, delivery duration, and courier terms for any district in Bangladesh.',
              inputSchema: {
                type: 'object',
                properties: {
                  district: { type: 'string', description: 'Destination district within Bangladesh' },
                },
                required: ['district'],
              },
            },
            {
              name: 'get_studio_contact',
              description: 'Retrieve official Adorous Fashion customer care WhatsApp, phone, email, and boutique location.',
              inputSchema: { type: 'object', properties: {} },
            },
          ],
        },
      }, { headers: corsHeaders });
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments || {};

      if (toolName === 'search_products') {
        const query = (args.query || '').toLowerCase();
        const category = args.category;
        const maxPrice = args.maxPrice ? Number(args.maxPrice) : undefined;

        let results = await loadPublicCatalog();
        if (category && category !== 'all') {
          results = results.filter((p) => p.category.toLowerCase() === category.toLowerCase());
        }
        if (query) {
          results = results.filter(
            (p) =>
              p.name.toLowerCase().includes(query) ||
              (p.tagline || '').toLowerCase().includes(query) ||
              (p.description || '').toLowerCase().includes(query) ||
              (p.categoryLabel || '').toLowerCase().includes(query)
          );
        }
        if (maxPrice !== undefined) {
          results = results.filter((p) => resolveCanonicalProductPricing(p).sellingPrice <= maxPrice);
        }

        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  results.slice(0, 10).map((p) => {
                    const pricing = resolveCanonicalProductPricing(p);
                    return {
                      id: p.id,
                      name: p.name,
                      slug: p.slug,
                      category: p.category,
                      price: pricing.sellingPrice,
                      originalPrice: pricing.comparePrice,
                      currency: 'BDT',
                      inStock: isProductAvailable(p),
                      tagline: p.tagline,
                      url: `${STORE_CONFIG.siteUrl}/${p.category}/${p.slug}`,
                    };
                  }),
                  null,
                  2
                ),
              },
            ],
          },
        }, { headers: corsHeaders });
      }

      if (toolName === 'get_product_details') {
        const catalog = await loadPublicCatalog();
        const p = catalog.find((prod) => prod.slug === args.slug);
        if (!p) {
          return NextResponse.json({
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Product '${args.slug}' not found` },
          }, { headers: corsHeaders });
        }
        const pricing = resolveCanonicalProductPricing(p);
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    name: p.name,
                    slug: p.slug,
                    category: p.category,
                    price: pricing.sellingPrice,
                    originalPrice: pricing.comparePrice,
                    currency: 'BDT',
                    inStock: isProductAvailable(p),
                    description: p.description,
                    details: p.details,
                    piecesIncluded: p.piecesIncluded,
                    colorways: p.colorways,
                    sizes: p.sizes,
                    url: `${STORE_CONFIG.siteUrl}/${p.category}/${p.slug}`,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        }, { headers: corsHeaders });
      }

      if (toolName === 'calculate_delivery') {
        const district = (args.district || '').toLowerCase();
        const isDhaka = district.includes('dhaka');
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    destination: args.district,
                    region: isDhaka ? 'Inside Dhaka Metro' : 'Outside Dhaka (All 64 Districts)',
                    shippingFee: isDhaka ? STORE_CONFIG.delivery.dhakaFee : STORE_CONFIG.delivery.outsideDhakaFee,
                    freeDeliveryThreshold: STORE_CONFIG.delivery.freeDeliveryThreshold,
                    currency: 'BDT',
                    deliveryEstimate: isDhaka ? STORE_CONFIG.delivery.dhakaDays : STORE_CONFIG.delivery.outsideDhakaDays,
                    paymentMethods: STORE_CONFIG.payments.accepted,
                    verification: 'Confirmed via WhatsApp before parcel dispatch',
                  },
                  null,
                  2
                ),
              },
            ],
          },
        }, { headers: corsHeaders });
      }

      if (toolName === 'get_studio_contact') {
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    brand: STORE_CONFIG.brandName,
                    phone: STORE_CONFIG.contact.phoneE164,
                    telLink: `tel:${STORE_CONFIG.contact.phoneE164}`,
                    whatsapp: STORE_CONFIG.contact.whatsappUrl,
                    email: STORE_CONFIG.contact.email,
                    location: STORE_CONFIG.location.fullDisplay,
                    serviceCoverage: STORE_CONFIG.delivery.coverage,
                    operatingHours: STORE_CONFIG.contact.hours,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        }, { headers: corsHeaders });
      }
    }

    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method '${method}' not found` },
    }, { headers: corsHeaders });
  } catch (err: unknown) {
    return NextResponse.json({
      jsonrpc: '2.0',
      error: { code: -32700, message: 'Parse error', data: (err as Error)?.message },
    }, { status: 400 });
  }
}
