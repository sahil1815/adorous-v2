/**
 * Single source of truth for Adorous Fashion business, delivery, payment,
 * exchange, warranty, and contact facts.
 *
 * Used across storefront pages, metadata, JSON-LD, Footer, trust policies,
 * markdown endpoints, llms.txt, llms-full.txt, and MCP API.
 */

export const STORE_CONFIG = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || 'https://adorousfashion.store').replace(/\/$/, ''),
  brandName: 'Adorous Fashion',
  tagline: 'Online Boutique in Rajshahi, Bangladesh — Fine Jewelry, Churi & Ladies\' Bags',
  description:
    'Online boutique in Rajshahi, Bangladesh offering jewelry sets, churi bangles, ladies\' bags, earrings, and lifestyle accessories with Cash on Delivery across all 64 districts.',
  location: {
    street: 'Devisingpara, Islampara area of Boalia',
    locality: 'Rajshahi',
    region: 'Rajshahi Division',
    country: 'BD',
    display: 'Rajshahi, Bangladesh',
    fullDisplay: 'Devisingpara, Islampara area of Boalia, Rajshahi, Bangladesh',
  },
  contact: {
    phoneE164: '+8801577731381',
    phoneDisplay: '+880 15-7773-1381',
    whatsappNumber: '8801577731381',
    whatsappUrl: 'https://wa.me/8801577731381',
    email: 'support@adorousfashion.store',
    hours: 'Saturday – Thursday: 10:00 AM – 10:00 PM BST; Friday: 2:00 PM – 10:00 PM BST',
  },
  delivery: {
    dhakaFee: 80,
    dhakaDays: '1–2 days',
    outsideDhakaFee: 130,
    outsideDhakaDays: '2–4 days',
    freeDeliveryThreshold: 2000,
    coverage: 'All 64 districts of Bangladesh',
    couriers: ['Steadfast Courier', 'Pathao Courier'] as const,
    summaryLine: 'Dhaka: 1–2 days (৳80) · Outside Dhaka: 2–4 days (৳130) · Free delivery on ৳2,000+',
  },
  payments: {
    accepted: ['Cash on Delivery (COD)', 'bKash', 'Nagad'] as const,
    summary: 'Cash on Delivery (COD) across all 64 districts, plus bKash and Nagad.',
  },
  exchange: {
    windowDays: 7,
    summary:
      '7-day size and style exchange for unworn items in original packaging across Bangladesh. Transit damage or manufacturing defects are replaced at zero cost.',
  },
  warranty: {
    jewelryChuriEarrings:
      '6-month warranty on jewelry sets, churi, and earrings covering plating color longevity and stone setting under normal wear.',
    bags:
      '1-year quality guarantee on ladies\' bags covering stitching, zippers, and hardware against manufacturing defects.',
    more:
      'Quality-checked before dispatch and eligible for 7-day exchange in unused condition with original packaging.',
  },
  /**
   * Confirmed external social profile URLs for schema.org `sameAs`.
   * Keep empty until verified social profile URLs are supplied by the owner.
   */
  sameAs: [] as readonly string[],
  defaultOgImage: {
    url: 'https://adorousfashion.store/images/hero/hero-still-life.jpg',
    width: 1200,
    height: 675,
    alt: 'Adorous Fashion Still-Life Jewelry, Churi & Bag Collection',
  },
  logo: {
    monogramUrl: 'https://adorousfashion.store/images/logo/logo-monogram.png',
    monogramPath: '/images/logo/logo-monogram.png',
  },
} as const;
