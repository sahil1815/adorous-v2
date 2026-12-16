import { prisma } from '@/lib/db';
import { PRODUCTS } from '@/data/catalogue';
import { STORE_CONFIG } from '@/lib/storeConfig';
import { getSeoSafeImageUrl } from '@/lib/imageOptimization';
import { resolveCanonicalProductPricing, isProductAvailable } from '@/lib/productPricing';

interface FeedProduct {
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
  featuredImage: string;
  galleryImages?: Array<string | { url: string }>;
  colorways?: Array<string | { name: string }>;
}

function escapeXml(unsafe: string): string {
  return (unsafe || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getGoogleProductCategory(category: string, slug: string): string {
  const cat = (category || '').toLowerCase();
  const s = (slug || '').toLowerCase();
  if (cat.includes('bag')) {
    return 'Apparel &amp; Accessories &gt; Handbags, Wallets &amp; Cases &gt; Handbags';
  }
  if (cat.includes('earring')) {
    return 'Apparel &amp; Accessories &gt; Jewelry &gt; Earrings';
  }
  if (cat.includes('churi')) {
    return 'Apparel &amp; Accessories &gt; Jewelry &gt; Bracelets';
  }
  if (cat.includes('jewelry')) {
    return 'Apparel &amp; Accessories &gt; Jewelry &gt; Jewelry Sets';
  }
  if (s.includes('umbrella')) {
    return 'Apparel &amp; Accessories &gt; Handbag &amp; Wallet Accessories';
  }
  if (s.includes('lamp')) {
    return 'Home &amp; Garden &gt; Lighting &gt; Lamps';
  }
  return 'Apparel &amp; Accessories';
}

export async function buildProductFeedXml(): Promise<string> {
  const BASE_URL = STORE_CONFIG.siteUrl;

  let products: FeedProduct[] = [];
  try {
    const dbProducts = await prisma.product.findMany({
      where: { isHidden: false },
      include: {
        galleryImages: true,
        colorways: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    products =
      dbProducts && dbProducts.length > 0
        ? dbProducts
        : PRODUCTS.filter((p) => !p.isHidden);
  } catch (error) {
    console.warn('[productFeed] Database query failed, falling back to static catalogue:', error);
    products = PRODUCTS.filter((p) => !p.isHidden);
  }

  const itemsXml = products
    .map((prod) => {
      const id = String(prod.id);
      const title = escapeXml(prod.name);
      const description = escapeXml(
        prod.description ||
          prod.tagline ||
          `${prod.name} — available from ${STORE_CONFIG.brandName} with Cash on Delivery across Bangladesh.`
      );
      const link = `${BASE_URL}/${prod.category}/${prod.slug}`;
      const imageUrl = getSeoSafeImageUrl(prod.featuredImage, BASE_URL);

      const available = isProductAvailable(prod);
      const availability = available ? 'in_stock' : 'out_of_stock';

      const { sellingPrice, comparePrice } = resolveCanonicalProductPricing(prod);
      const hasDiscount = Boolean(comparePrice && comparePrice > sellingPrice);
      const basePriceFormatted = hasDiscount ? `${comparePrice} BDT` : `${sellingPrice} BDT`;
      const salePriceFormatted = hasDiscount ? `${sellingPrice} BDT` : '';

      const categoryPath = getGoogleProductCategory(prod.category, prod.slug);
      const productType = escapeXml(`${prod.categoryLabel || prod.category}`);

      const colorNames = (prod.colorways || [])
        .map((c) => (typeof c === 'string' ? c : c.name))
        .filter(Boolean);
      const primaryColor = colorNames.length > 0 ? escapeXml(colorNames.join(' / ')) : '';

      const additionalImages = (prod.galleryImages || [])
        .map((g) => (typeof g === 'string' ? g : g.url))
        .filter((url) => url && url !== prod.featuredImage)
        .slice(0, 5)
        .map((url) => {
          const absUrl = getSeoSafeImageUrl(url, BASE_URL);
          return `<g:additional_image_link>${escapeXml(absUrl)}</g:additional_image_link>`;
        })
        .join('\n      ');

      const shippingXml =
        sellingPrice >= STORE_CONFIG.delivery.freeDeliveryThreshold
          ? `<g:shipping>
        <g:country>BD</g:country>
        <g:service>Free Nationwide Delivery (৳2,000+)</g:service>
        <g:price>0 BDT</g:price>
      </g:shipping>`
          : `<g:shipping>
        <g:country>BD</g:country>
        <g:region>Dhaka</g:region>
        <g:service>Dhaka Standard Delivery (1–2 days)</g:service>
        <g:price>${STORE_CONFIG.delivery.dhakaFee} BDT</g:price>
      </g:shipping>
      <g:shipping>
        <g:country>BD</g:country>
        <g:service>Outside Dhaka Nationwide Delivery (2–4 days)</g:service>
        <g:price>${STORE_CONFIG.delivery.outsideDhakaFee} BDT</g:price>
      </g:shipping>`;

      return `    <item>
      <g:id>${escapeXml(id)}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(imageUrl)}</g:image_link>
      ${additionalImages}
      <g:brand>${escapeXml(STORE_CONFIG.brandName)}</g:brand>
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${basePriceFormatted}</g:price>
      ${hasDiscount ? `<g:sale_price>${salePriceFormatted}</g:sale_price>` : ''}
      ${primaryColor ? `<g:color>${primaryColor}</g:color>` : ''}
      <g:google_product_category>${categoryPath}</g:google_product_category>
      <g:product_type>${productType}</g:product_type>
      ${shippingXml}
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>${escapeXml(STORE_CONFIG.brandName)} Product Catalogue</title>
    <link>${BASE_URL}</link>
    <description>${escapeXml(STORE_CONFIG.description)}</description>
${itemsXml}
  </channel>
</rss>`;
}
