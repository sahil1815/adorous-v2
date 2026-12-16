import { STORE_CONFIG } from '@/lib/storeConfig';

export const HOMEPAGE_MARKDOWN = `# ${STORE_CONFIG.brandName} — Fine Jewelry, Churi & Ladies' Bags

> ${STORE_CONFIG.brandName} (${STORE_CONFIG.siteUrl}) is an online boutique based in ${STORE_CONFIG.location.display}. We curate fine jewelry sets, silk-thread and velvet churi bangles, PU leather and woven ladies' bags, earrings, and lifestyle accessories, with nationwide Cash on Delivery (COD) across all 64 districts in Bangladesh and personal WhatsApp order confirmation.

## Trust & Service Commitments
- **Cash on Delivery (COD)**: Available nationwide across all 64 districts in Bangladesh (bKash and Nagad also accepted).
- **Fast Dispatch**: Dhaka: ${STORE_CONFIG.delivery.dhakaDays} (৳${STORE_CONFIG.delivery.dhakaFee}); Outside Dhaka: ${STORE_CONFIG.delivery.outsideDhakaDays} (৳${STORE_CONFIG.delivery.outsideDhakaFee}); Free delivery on orders of ৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()}+.
- **Personal Order Confirmation**: Every order is confirmed via WhatsApp (${STORE_CONFIG.contact.phoneE164}) before dispatch.
- **Warranty**: ${STORE_CONFIG.warranty.jewelryChuriEarrings} ${STORE_CONFIG.warranty.bags}
- **7-Day Exchange**: ${STORE_CONFIG.exchange.summary}

## Core Collections
- **[Jewelry Sets](${STORE_CONFIG.siteUrl}/jewelry)**: 5-piece and 2-piece fine jewelry suites for festive and bridal occasions.
- **[Ladies' Bags](${STORE_CONFIG.siteUrl}/bags)**: Structured PU leather satchels, woven tweed handbags, and everyday commuter totes.
- **[Churi (Bangles)](${STORE_CONFIG.siteUrl}/churi)**: Silk thread bangle collections and velvet churi stacks in standard sizes 2-4 (57mm), 2-6 (60mm), and 2-8 (64mm).
- **[Earrings](${STORE_CONFIG.siteUrl}/earrings)**: Statement jhumkas and bell earrings with hypoallergenic finishes.
- **[Curated Lifestyle & More](${STORE_CONFIG.siteUrl}/more)**: Compact UV-protective folding umbrellas and lifestyle accessories.
- **[Festive Lookbook 2026](${STORE_CONFIG.siteUrl}/lookbook)**: Curated celebration styling and pairing inspirations.
- **[Official Pricing & Product Catalogue](${STORE_CONFIG.siteUrl}/pricing)**: Complete itemized price list in Bangladeshi Taka (৳ BDT).
- **[Shop All Products](${STORE_CONFIG.siteUrl}/shop)**: Browse the complete catalogue.

## Contact & Boutique Details
- **WhatsApp**: [${STORE_CONFIG.contact.phoneE164}](${STORE_CONFIG.contact.whatsappUrl})
- **Direct Phone**: [${STORE_CONFIG.contact.phoneE164}](tel:${STORE_CONFIG.contact.phoneE164})
- **Email**: [${STORE_CONFIG.contact.email}](mailto:${STORE_CONFIG.contact.email})
- **Location**: ${STORE_CONFIG.location.fullDisplay} (Nationwide shipping across all 64 districts)

## Client Care & Legal Pages
- [About the Boutique](${STORE_CONFIG.siteUrl}/about): Our story, still-life photography policy, and quality standards.
- [Contact Studio](${STORE_CONFIG.siteUrl}/contact): WhatsApp, phone, and email support.
- [Delivery & COD Information](${STORE_CONFIG.siteUrl}/delivery-payment): Delivery rates, timelines, and Cash on Delivery terms.
- [Returns & Exchange Policy](${STORE_CONFIG.siteUrl}/returns-exchange): 7-day exchange window and product warranties.
- [Churi Sizing Guide](${STORE_CONFIG.siteUrl}/size-fit): Size chart for churi bangles (2-4, 2-6, 2-8).
- [Frequently Asked Questions](${STORE_CONFIG.siteUrl}/faq): Answers to common customer questions.
- [Terms of Service](${STORE_CONFIG.siteUrl}/terms): Ordering terms, warranty, and sales agreement.
- [Privacy Policy](${STORE_CONFIG.siteUrl}/privacy): Customer privacy and data protection policy.

## Machine-Readable Resources
- [LLMs Reference](${STORE_CONFIG.siteUrl}/llms.txt): Plain text specification for language models.
- [MCP Server Card](${STORE_CONFIG.siteUrl}/.well-known/mcp/server-card.json): Model Context Protocol SEP-1649 capabilities card.
- [Sitemap](${STORE_CONFIG.siteUrl}/sitemap.xml): Complete XML sitemap of indexable pages and products.
`;
