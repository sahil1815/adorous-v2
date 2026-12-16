import { HOMEPAGE_MARKDOWN } from '@/lib/homepageMarkdown';
import { PRODUCTS, CATEGORIES } from '@/data/catalogue';
import { STORE_CONFIG } from '@/lib/storeConfig';

const BASE_URL = STORE_CONFIG.siteUrl;

export function getPageMarkdown(path: string): string | null {
  const cleanPath = path.toLowerCase().replace(/\/$/, '') || '/';

  if (cleanPath === '/') {
    return HOMEPAGE_MARKDOWN;
  }

  if (cleanPath === '/shop') {
    const productList = PRODUCTS.filter((p) => !p.isHidden)
      .map((p, idx) => {
        const directUrl = `${BASE_URL}/${p.category}/${p.slug}`;
        const price = Math.round(p.price);
        const originalPrice = p.originalPrice ? Math.round(p.originalPrice) : null;
        const discount = originalPrice && originalPrice > price ? ` (Original: ৳${originalPrice})` : '';
        const stock = p.inStock ? 'In Stock' : 'Out of Stock';
        return `${idx + 1}. **[${p.name}](${directUrl})** — ৳${price} BDT${discount} [${stock}]
   - Category: ${p.categoryLabel || p.category}
   - Tagline: ${p.tagline || 'Curated boutique piece'}`;
      })
      .join('\n\n');

    return `# ${STORE_CONFIG.brandName} — Complete Shop Catalogue

> Browse fine jewelry sets, churi bangles, PU leather and woven ladies' bags, earrings, and lifestyle accessories. Nationwide Cash on Delivery (COD) across all 64 districts in Bangladesh with personal WhatsApp confirmation.

## Trust & Fulfillment
- **Nationwide Cash on Delivery**: Available across all 64 districts in Bangladesh (bKash and Nagad also accepted).
- **Fast Dispatch**: ${STORE_CONFIG.delivery.summaryLine}.
- **7-Day Exchange**: ${STORE_CONFIG.exchange.summary}
- **WhatsApp Support**: [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl})

## Available Products (${PRODUCTS.length} Items)

${productList}

---
- [Official Pricing Table](${BASE_URL}/pricing)
- [Bangle Size & Fit Guide](${BASE_URL}/size-fit)
- [Delivery & Payment Details](${BASE_URL}/delivery-payment)
`;
  }

  if (cleanPath === '/pricing') {
    const rows = PRODUCTS.filter((p) => !p.isHidden)
      .map((p) => {
        const price = Math.round(p.price);
        const originalPrice = p.originalPrice ? Math.round(p.originalPrice) : null;
        const discount = originalPrice && originalPrice > price ? `৳${originalPrice}` : '—';
        const stock = p.inStock ? 'In Stock' : 'Out of Stock';
        const link = `[${p.name}](${BASE_URL}/${p.category}/${p.slug})`;
        return `| ${link} | ${p.categoryLabel || p.category} | **৳${price}** | ${discount} | ${stock} |`;
      })
      .join('\n');

    return `# Official Pricing & Product Catalogue — ${STORE_CONFIG.brandName}

> Itemized price list in Bangladeshi Taka (৳ BDT) across fine jewelry sets, churi bangles, ladies' bags, earrings, and lifestyle items. Cash on Delivery (COD) across Bangladesh.

## Pricing Table

| Product Name | Collection | Current Price (BDT) | Original Price | Status |
|---|---|---|---|---|
${rows}

## Delivery Charges & Transit Times
- **Dhaka Metro**: ৳${STORE_CONFIG.delivery.dhakaFee} flat delivery fee · ${STORE_CONFIG.delivery.dhakaDays}.
- **Outside Dhaka (63 Districts)**: ৳${STORE_CONFIG.delivery.outsideDhakaFee} flat delivery fee · ${STORE_CONFIG.delivery.outsideDhakaDays}.
- **Free Delivery**: Orders of ৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()} and above ship free nationwide.
- **Payment Methods**: ${STORE_CONFIG.payments.accepted.join(', ')}.

---
- [Browse Shop](${BASE_URL}/shop)
- [Delivery & Payment Policy](${BASE_URL}/delivery-payment)
- [Contact Support via WhatsApp](${BASE_URL}/contact)
`;
  }

  if (cleanPath === '/delivery-payment') {
    return `# Delivery & Cash on Delivery (COD) Information — ${STORE_CONFIG.brandName}

> Reliable door-to-door courier service across all 64 districts of Bangladesh with zero mandatory advance payment on Cash on Delivery.

## Delivery Coverage & Fees
- **Dhaka Metro & Greater Dhaka**:
  - Delivery Fee: **৳${STORE_CONFIG.delivery.dhakaFee} Flat Rate**
  - Timeline: **${STORE_CONFIG.delivery.dhakaDays}**
  - Courier Partners: ${STORE_CONFIG.delivery.couriers.join(', ')}
- **Outside Dhaka (All 63 Districts)**:
  - Delivery Fee: **৳${STORE_CONFIG.delivery.outsideDhakaFee} Flat Rate**
  - Timeline: **${STORE_CONFIG.delivery.outsideDhakaDays}**
  - Coverage: All upazilas, zilas, and regional hubs
- **Free Delivery**: Orders of **৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()} and above** ship free nationwide.

## Cash on Delivery (COD) & Payment Terms
- **Accepted Payments**: ${STORE_CONFIG.payments.accepted.join(', ')}.
- **Zero Advance Payment**: Pay in cash when the courier hands the parcel to your doorstep.
- **WhatsApp Order Verification**: Every order receives a personal WhatsApp confirmation (${STORE_CONFIG.contact.phoneE164}) before dispatch.
- **Inspection**: You may inspect the parcel exterior and invoice before paying the rider.

## Contact Support
- **WhatsApp**: [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl})
- **Direct Phone**: [${STORE_CONFIG.contact.phoneE164}](tel:${STORE_CONFIG.contact.phoneE164})
- **Email**: [${STORE_CONFIG.contact.email}](mailto:${STORE_CONFIG.contact.email})
`;
  }

  if (cleanPath === '/returns-exchange') {
    return `# 7-Day Doorstep Exchange & Warranty Policy — ${STORE_CONFIG.brandName}

> 7-day size and style exchange policy across Bangladesh, with a 6-month warranty on jewelry, churi, and earrings and a 1-year quality guarantee on bags.

## Core Policy Pillars
1. **6-Month Warranty (Jewelry, Churi & Earrings)**: ${STORE_CONFIG.warranty.jewelryChuriEarrings}
2. **1-Year Quality Guarantee (Ladies' Bags)**: ${STORE_CONFIG.warranty.bags}
3. **7-Day Exchange Window**: Notify our team within 7 calendar days of delivery to initiate a size or style exchange.
4. **Condition**: Items must remain unworn in original packaging with tags intact.
5. **Transit Damage or Defect**: Replaced at zero cost to you.
6. **Exchange Hotline**: Message our team on WhatsApp at [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl}) with your order ID.
`;
  }

  if (cleanPath === '/size-fit') {
    return `# Churi (Bangle) & Jewelry Sizing Guide — ${STORE_CONFIG.brandName}

> Traditional South Asian bangle sizing is measured at the hand knuckles circumference, NOT the wrist, because rigid bangles must slip over the widest part of the hand.

## Churi Sizing Chart

| Size (BD / Indian) | Inner Diameter | Hand Knuckle Circumference | Fit Profile |
|---|---|---|---|
| **2-4** | 2.25" (5.7 cm / 57 mm) | 7.0" – 7.5" (17.8 – 19.0 cm) | Petite / Slender Hand |
| **2-6** | 2.375" (6.0 cm / 60 mm) | 7.5" – 8.0" (19.0 – 20.3 cm) | Standard Bangladeshi Hand (~70% of buyers) |
| **2-8** | 2.50" (6.4 cm / 64 mm) | 8.0" – 8.5" (20.3 – 21.6 cm) | Comfort / Wider Knuckles |

## How to Measure at Home
1. Bring thumb and little finger together as if sliding a bangle on.
2. Wrap a soft measuring tape or strip of paper snugly around the widest point across your knuckles.
3. Measure against a ruler and match to the table above.

## Fit Assistance
Unsure of your size? Message us on WhatsApp: [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl}).
`;
  }

  if (cleanPath === '/about') {
    return `# About ${STORE_CONFIG.brandName} — Online Boutique in Rajshahi, Bangladesh

> ${STORE_CONFIG.description}

## Our Design Ethos & Strict Still-Life Policy
- **Zero Human Models**: ${STORE_CONFIG.brandName} adheres strictly to still-life product photography only — no human models, faces, or figures anywhere on the site.
- **Materials & Care**: Jewelry, churi, and earrings feature anti-tarnish, hypoallergenic protective finishes backed by a 6-month warranty; handbags are crafted in PU leather or woven tweed backed by a 1-year quality guarantee.
- **Nationwide Dispatch**: Operating from ${STORE_CONFIG.location.fullDisplay}, delivering to all 64 districts.
`;
  }

  if (cleanPath === '/faq') {
    return `# Frequently Asked Questions — ${STORE_CONFIG.brandName}

### Do I need to pay any advance before delivery?
No. Cash on Delivery (COD) is available across all 64 districts with zero advance payment required. bKash and Nagad are also accepted.

### What are the delivery charges and delivery times?
- **Dhaka**: ৳${STORE_CONFIG.delivery.dhakaFee} · ${STORE_CONFIG.delivery.dhakaDays}.
- **Outside Dhaka (63 Districts)**: ৳${STORE_CONFIG.delivery.outsideDhakaFee} · ${STORE_CONFIG.delivery.outsideDhakaDays}.
- **Free Delivery**: Orders of ৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()} and above qualify for free delivery nationwide.

### Can I check the parcel before paying?
Yes, you may inspect the exterior package condition and invoice before paying the courier rider.

### Can I exchange an item if the size does not fit?
Yes, we offer a 7-day size and style exchange across Bangladesh on unworn items in original packaging. Contact WhatsApp ${STORE_CONFIG.contact.phoneE164} with your Order ID.

### How do I determine my bangle size?
Refer to our [Size & Fit Guide](${BASE_URL}/size-fit). Size 2-6 (60 mm inner diameter) is the most common standard fit (~70% of buyers).
`;
  }

  if (cleanPath === '/contact') {
    return `# Contact ${STORE_CONFIG.brandName}

- **WhatsApp Support**: [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl})
- **Direct Phone**: [${STORE_CONFIG.contact.phoneE164}](tel:${STORE_CONFIG.contact.phoneE164})
- **Email**: [${STORE_CONFIG.contact.email}](mailto:${STORE_CONFIG.contact.email})
- **Boutique Address**: ${STORE_CONFIG.location.fullDisplay}
- **Operating Hours**: ${STORE_CONFIG.contact.hours}
`;
  }

  const categorySlug = cleanPath.replace(/^\//, '');
  const matchedCategory = CATEGORIES.find((c) => c.slug.toLowerCase() === categorySlug);
  if (matchedCategory) {
    const categoryProducts = PRODUCTS.filter((p) => p.category.toLowerCase() === categorySlug && !p.isHidden)
      .map((p, idx) => {
        const directUrl = `${BASE_URL}/${p.category}/${p.slug}`;
        const price = Math.round(p.price);
        const stock = p.inStock ? 'In Stock' : 'Out of Stock';
        return `${idx + 1}. **[${p.name}](${directUrl})** — ৳${price} BDT [${stock}]
   - ${p.description || p.tagline || 'Curated boutique piece'}`;
      })
      .join('\n\n');

    return `# ${matchedCategory.name} — ${STORE_CONFIG.brandName}

> ${matchedCategory.blurb} Nationwide Cash on Delivery (COD) across all 64 districts of Bangladesh.

## Available ${matchedCategory.name}

${categoryProducts || 'No products currently active in this collection.'}

---
- [Browse Full Catalogue](${BASE_URL}/shop)
- [Official Pricing Table](${BASE_URL}/pricing)
- [Contact Atelier on WhatsApp](${BASE_URL}/contact)
`;
  }

  return null;
}
