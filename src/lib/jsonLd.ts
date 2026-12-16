import { Product, Review } from '@/types';
import { STORE_CONFIG } from '@/lib/storeConfig';
import { getSeoSafeImageUrl } from '@/lib/imageOptimization';
import { resolveCanonicalProductPricing, isProductAvailable } from '@/lib/productPricing';

const SITE_URL = STORE_CONFIG.siteUrl;
const NEXT_YEAR_ISO = () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

function buildMerchantReturnPolicyNode(includeId = false) {
  return {
    '@type': 'MerchantReturnPolicy',
    ...(includeId ? { '@id': `${SITE_URL}/#return-policy` } : {}),
    applicableCountry: 'BD',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: STORE_CONFIG.exchange.windowDays,
    returnMethod: 'https://schema.org/ReturnByMail',
    refundType: 'https://schema.org/ExchangeRefund',
  };
}

function buildOfferShippingDetails(sellingPrice: number) {
  if (sellingPrice >= STORE_CONFIG.delivery.freeDeliveryThreshold) {
    return [
      {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: 0,
          currency: 'BDT',
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: 'BD',
        },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: {
            '@type': 'QuantitativeValue',
            minValue: 0,
            maxValue: 1,
            unitCode: 'DAY',
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: 1,
            maxValue: 4,
            unitCode: 'DAY',
          },
        },
      },
    ];
  }

  return [
    {
      '@type': 'OfferShippingDetails',
      shippingRate: {
        '@type': 'MonetaryAmount',
        value: STORE_CONFIG.delivery.dhakaFee,
        currency: 'BDT',
      },
      shippingDestination: {
        '@type': 'DefinedRegion',
        addressCountry: 'BD',
        addressRegion: 'Dhaka',
      },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: {
          '@type': 'QuantitativeValue',
          minValue: 0,
          maxValue: 1,
          unitCode: 'DAY',
        },
        transitTime: {
          '@type': 'QuantitativeValue',
          minValue: 1,
          maxValue: 2,
          unitCode: 'DAY',
        },
      },
    },
    {
      '@type': 'OfferShippingDetails',
      shippingRate: {
        '@type': 'MonetaryAmount',
        value: STORE_CONFIG.delivery.outsideDhakaFee,
        currency: 'BDT',
      },
      shippingDestination: {
        '@type': 'DefinedRegion',
        addressCountry: 'BD',
      },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: {
          '@type': 'QuantitativeValue',
          minValue: 0,
          maxValue: 1,
          unitCode: 'DAY',
        },
        transitTime: {
          '@type': 'QuantitativeValue',
          minValue: 2,
          maxValue: 4,
          unitCode: 'DAY',
        },
      },
    },
  ];
}

function extractConfirmedMaterial(product: Product): string | undefined {
  const text = [
    product.tagline || '',
    product.description || '',
    ...(product.details || []),
  ]
    .join(' ')
    .toLowerCase();

  const materials: string[] = [];
  if (/\bpu\s*leather\b|\bfaux\s*leather\b/.test(text)) materials.push('PU Leather');
  if (/\bsilk\s*thread\b/.test(text)) materials.push('Silk Thread');
  if (/\btweed\b/.test(text)) materials.push('Woven Tweed');
  if (/\bvelvet\b/.test(text)) materials.push('Velvet');
  if (/\bbrass\b/.test(text)) materials.push('Brass');
  if (/\balloy\b/.test(text)) materials.push('Metal Alloy');
  if (/\bglass\b/.test(text)) materials.push('Glass');
  if (/\bpolyester\b|\bpongee\b/.test(text)) materials.push('Polyester');

  return materials.length > 0 ? materials.join(', ') : undefined;
}

export function buildHomeJsonLd(
  categories: Array<{ slug: string; name: string }>,
  featuredProducts: Product[]
) {
  const organizationNode: Record<string, unknown> = {
    '@type': ['Organization', 'OnlineStore'],
    '@id': `${SITE_URL}/#organization`,
    name: STORE_CONFIG.brandName,
    url: SITE_URL,
    logo: {
      '@type': 'ImageObject',
      '@id': `${SITE_URL}/#logo`,
      url: STORE_CONFIG.logo.monogramUrl,
      contentUrl: STORE_CONFIG.logo.monogramUrl,
      caption: `${STORE_CONFIG.brandName} Monogram`,
    },
    image: {
      '@type': 'ImageObject',
      '@id': `${SITE_URL}/#hero-image`,
      url: STORE_CONFIG.defaultOgImage.url,
      caption: STORE_CONFIG.defaultOgImage.alt,
    },
    description: STORE_CONFIG.description,
    telephone: STORE_CONFIG.contact.phoneE164,
    email: STORE_CONFIG.contact.email,
    currenciesAccepted: 'BDT',
    paymentAccepted: [...STORE_CONFIG.payments.accepted],
    address: {
      '@type': 'PostalAddress',
      streetAddress: STORE_CONFIG.location.street,
      addressLocality: STORE_CONFIG.location.locality,
      addressRegion: STORE_CONFIG.location.region,
      addressCountry: STORE_CONFIG.location.country,
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: STORE_CONFIG.contact.phoneE164,
        contactType: 'customer service',
        email: STORE_CONFIG.contact.email,
        areaServed: 'BD',
        availableLanguage: ['English', 'Bengali'],
      },
    ],
    hasMerchantReturnPolicy: {
      '@id': `${SITE_URL}/#return-policy`,
    },
    hasShippingService: [
      {
        '@type': 'ShippingService',
        name: 'Dhaka Standard Delivery',
        shippingConditions: {
          '@type': 'ShippingConditions',
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'BD',
            addressRegion: 'Dhaka',
          },
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: STORE_CONFIG.delivery.dhakaFee,
            currency: 'BDT',
          },
          transitTime: {
            '@type': 'ServicePeriod',
            duration: {
              '@type': 'QuantitativeValue',
              minValue: 1,
              maxValue: 2,
              unitCode: 'DAY',
            },
          },
        },
      },
      {
        '@type': 'ShippingService',
        name: 'Nationwide Delivery (Outside Dhaka)',
        shippingConditions: {
          '@type': 'ShippingConditions',
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'BD',
          },
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: STORE_CONFIG.delivery.outsideDhakaFee,
            currency: 'BDT',
          },
          transitTime: {
            '@type': 'ServicePeriod',
            duration: {
              '@type': 'QuantitativeValue',
              minValue: 2,
              maxValue: 4,
              unitCode: 'DAY',
            },
          },
        },
      },
    ],
  };

  if (STORE_CONFIG.sameAs.length > 0) {
    organizationNode.sameAs = [...STORE_CONFIG.sameAs];
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildMerchantReturnPolicyNode(true),
      organizationNode,
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: STORE_CONFIG.brandName,
        description: STORE_CONFIG.tagline,
        publisher: {
          '@id': `${SITE_URL}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_URL}/shop?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
        inLanguage: 'en-BD',
      },
      {
        '@type': 'WebPage',
        '@id': `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: `${STORE_CONFIG.brandName} — Fine Jewelry, Churi & Ladies' Bags | Bangladesh`,
        description: STORE_CONFIG.description,
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
        about: {
          '@id': `${SITE_URL}/#organization`,
        },
        inLanguage: 'en-BD',
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/#featured-collections`,
        name: 'Boutique Collections',
        itemListElement: categories.map((cat, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: cat.name,
          url: `${SITE_URL}/${cat.slug}`,
        })),
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/#curated-products`,
        name: 'Featured Boutique Pieces',
        numberOfItems: featuredProducts.length,
        itemListElement: featuredProducts.map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: p.name,
          url: `${SITE_URL}/${p.category}/${p.slug}`,
        })),
      },
    ],
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.name,
      item: entry.url,
    })),
  };
}

export function buildCategoryJsonLd(
  cat: { slug: string; name: string; blurb: string },
  products: Product[]
) {
  const categoryUrl = `${SITE_URL}/${cat.slug}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${categoryUrl}#webpage`,
        url: categoryUrl,
        name: `${cat.name} Collection | ${STORE_CONFIG.brandName}`,
        description: cat.blurb,
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
        breadcrumb: {
          '@id': `${categoryUrl}#breadcrumb`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${categoryUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: cat.name,
            item: categoryUrl,
          },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${categoryUrl}#itemlist`,
        name: `${cat.name} Catalog`,
        numberOfItems: products.length,
        itemListElement: products.map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: p.name,
          url: `${SITE_URL}/${p.category}/${p.slug}`,
        })),
      },
    ],
  };
}

export function buildProductJsonLd(product: Product, approvedReviews: Review[]) {
  const productUrl = `${SITE_URL}/${product.category}/${product.slug}`;
  const { sellingPrice } = resolveCanonicalProductPricing(product);
  const available = isProductAvailable(product);
  const priceValidUntil = NEXT_YEAR_ISO();
  const material = extractConfirmedMaterial(product);
  const shippingDetails = buildOfferShippingDetails(sellingPrice);
  const returnPolicy = buildMerchantReturnPolicyNode(false);

  const imageUrls = Array.from(
    new Set(
      [product.featuredImage, ...(product.galleryImages || [])]
        .filter(Boolean)
        .map((img) => getSeoSafeImageUrl(img, SITE_URL))
    )
  );

  const buildOffer = (variantUrl: string, variantInStock: boolean) => ({
    '@type': 'Offer',
    url: variantUrl,
    priceCurrency: 'BDT',
    price: sellingPrice,
    priceValidUntil,
    availability: variantInStock
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: {
      '@type': 'Organization',
      name: STORE_CONFIG.brandName,
      url: SITE_URL,
    },
    hasMerchantReturnPolicy: returnPolicy,
    shippingDetails,
  });

  const realReviews = approvedReviews.filter((r) => r.status === 'approved');
  const reviewCount = realReviews.length;
  const avgRating =
    reviewCount > 0
      ? Number(
          (realReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1)
        )
      : 0;

  const reviewNodes =
    reviewCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: avgRating,
            reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
          review: realReviews.slice(0, 5).map((r) => ({
            '@type': 'Review',
            author: {
              '@type': 'Person',
              name: r.customerName,
            },
            datePublished: r.createdAt.split('T')[0],
            reviewBody: r.comment,
            reviewRating: {
              '@type': 'Rating',
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {};

  // Multi-variant products use Schema.org ProductGroup with hasVariant
  if (product.colorways && product.colorways.length > 1) {
    return {
      '@context': 'https://schema.org',
      '@type': 'ProductGroup',
      name: product.name,
      url: productUrl,
      productGroupID: product.id,
      description: product.description || product.tagline,
      brand: {
        '@type': 'Brand',
        name: STORE_CONFIG.brandName,
      },
      category: product.categoryLabel || product.category,
      ...(material ? { material } : {}),
      variesBy: ['https://schema.org/color'],
      image: imageUrls,
      ...reviewNodes,
      hasVariant: product.colorways.map((cw) => {
        const variantUrl = `${productUrl}?colour=${encodeURIComponent(cw.id)}`;
        const variantImage = cw.image
          ? getSeoSafeImageUrl(cw.image, SITE_URL)
          : imageUrls[0];
        const variantAvailable = available && (cw.inStock ?? true);
        return {
          '@type': 'Product',
          name: `${product.name} — ${cw.name}`,
          sku: `${product.id}-${cw.id}`,
          url: variantUrl,
          image: [variantImage],
          color: cw.name,
          ...(material ? { material } : {}),
          brand: {
            '@type': 'Brand',
            name: STORE_CONFIG.brandName,
          },
          offers: buildOffer(variantUrl, variantAvailable),
        };
      }),
    };
  }

  // Single-colorway product uses Schema.org Product
  const primaryColor = product.colorways?.[0]?.name;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url: productUrl,
    image: imageUrls,
    description: product.description || product.tagline,
    sku: product.id,
    brand: {
      '@type': 'Brand',
      name: STORE_CONFIG.brandName,
    },
    category: product.categoryLabel || product.category,
    ...(primaryColor ? { color: primaryColor } : {}),
    ...(material ? { material } : {}),
    ...reviewNodes,
    offers: buildOffer(productUrl, available),
  };
}
