import { Product } from "@/types";
import catalogueJson from "./products_catalogue.json";

export const PRODUCTS: Product[] = (catalogueJson as any[]).map((p) => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  category: p.category,
  categoryLabel: p.categoryLabel,
  tagline: p.tagline,
  price: Math.round(p.price),
  originalPrice: p.originalPrice ? Math.round(p.originalPrice) : null,
  discount: p.discount !== undefined && p.discount !== null ? Math.round(p.discount) : null,
  discountType: p.discountType ?? 'percent',
  description: p.description,
  details: p.details,
  piecesIncluded: p.piecesIncluded,
  complimentaryItem: p.complimentaryItem ?? null,
  colorways: p.colorways,
  sizes: p.sizes || (p.category === 'churi' ? ['2-4 (57mm)', '2-6 (60mm)', '2-8 (64mm)'] : undefined),
  allowMultipleColors: p.allowMultipleColors !== undefined ? p.allowMultipleColors : (p.category === 'churi' ? true : undefined),
  allowMultipleSizes: p.allowMultipleSizes !== undefined ? p.allowMultipleSizes : (p.category === 'churi' ? false : undefined),
  hasCustomNote: p.hasCustomNote !== undefined ? p.hasCustomNote : (p.category === 'churi' ? true : undefined),
  customNotePrompt: p.customNotePrompt || (p.category === 'churi' ? 'Custom wrist measurement (mm), size mix, or special request...' : null),
  featuredImage: p.featuredImage,
  galleryImages: p.galleryImages.map((g: any) => g.url),
  isNewDrop: p.isNewDrop ?? false,
  isGiftPick: p.isGiftPick ?? false,
  isBestseller: p.isBestseller ?? false,
  inStock: p.inStock ?? true,
  stockQty: p.stockQty,
  featuredRank: p.featuredRank,
  seoKeywords: p.seoKeywords,
}));

export interface CategoryBuyerGuide {
  heading: string;
  intro: string;
  tips: string[];
  banglaTerms: string;
}

export interface CategoryMeta {
  slug: string;
  name: string;
  count: string;
  image: string;
  blurb: string;
  buyerGuide: CategoryBuyerGuide;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    slug: "jewelry",
    name: "Jewelry Sets",
    count: "19 Designs",
    image: "https://cdn.shopify.com/s/files/1/0693/0402/5136/files/goldenjewellery_1.png?v=1782823176",
    blurb: "5-piece fine jewelry gift box sets and 2-piece crystal & pearl necklace-earring duos.",
    buyerGuide: {
      heading: "How to Choose a Jewelry Set",
      intro:
        "Choose a 2-piece necklace and earring duo for dinners, holud functions, and minimal festive wear, or a 5-piece set (necklace, earrings, bracelet, ring, and PU leather gift case) for gifting and formal celebrations. All jewelry sets carry an anti-tarnish, hypoallergenic finish and our 6-month warranty.",
      tips: [
        "2-Piece Sets: Lightweight necklace and matching earrings for versatile pairing with sarees, salwar kameez, or gowns.",
        "5-Piece Box Sets: Complete coordinated suite in a PU leather gift case — ready for bridal or anniversary gifting.",
        "Care in Bangladesh weather: Apply perfume before wearing and wipe with a dry soft cloth before storing.",
      ],
      banglaTerms: "নেকলেস সেট (Necklace Set) · ফাইন জুয়েলারি (Fine Jewelry) · গিফট বক্স সেট (Gift Box Set)",
    },
  },
  {
    slug: "bags",
    name: "Ladies' Bags",
    count: "8 Designs",
    image: "https://cdn.shopify.com/s/files/1/0693/0402/5136/files/solid-white-1.png?v=1782911196",
    blurb: "Structured PU leather satchels, woven tweed handbags, and everyday commuter totes.",
    buyerGuide: {
      heading: "How to Choose the Right Ladies' Bag",
      intro:
        "Pick a structured PU leather or tweed top-handle satchel when you want a compact silhouette with a detachable crossbody strap for events and office meetings, or choose a roomy commuter tote when carrying notebooks, bottles, or daily essentials. All bags include our 1-year quality guarantee on stitching, zippers, and hardware.",
      tips: [
        "Structured Satchels: Hold their shape upright and carry phone, wallet, keys, and small essentials with top-handle or crossbody styling.",
        "Commuter Totes: Wider interior capacity with easy wipe-clean PU leather surfaces for university, office, and daily errands.",
        "Care: Wipe gently with a dry or slightly damp cloth and store upright away from direct heat.",
      ],
      banglaTerms: "লেডিস ব্যাগ (Ladies' Bag) · হ্যান্ডব্যাগ (Handbag) · পিউ লেদার ব্যাগ (PU Leather Bag) · টোট ব্যাগ (Tote Bag)",
    },
  },
  {
    slug: "churi",
    name: "Churi (Bangles)",
    count: "4 Designs",
    image: "https://cdn.shopify.com/s/files/1/0693/0402/5136/files/Combo-3.png?v=1782974184",
    blurb: "Silk thread bangle sets and festive churi stacks in standard 2-4, 2-6, and 2-8 sizes.",
    buyerGuide: {
      heading: "How to Choose & Size Churi (Bangles)",
      intro:
        "Rigid churi bangles must slide over the widest part of your hand knuckles — not just your wrist. Size 2-6 (60 mm inner diameter) is the most common standard fit across Bangladesh (~70% of buyers), while 2-4 (57 mm) suits petite hands and 2-8 (64 mm) suits wider knuckles. Every churi order includes a 7-day size exchange and 6-month warranty.",
      tips: [
        "Measure knuckles with thumb and little finger pinched together before picking 2-4, 2-6, or 2-8.",
        "Multi-color sets let you wear one pair for subtle daily wear or stack the full set for Eid and weddings.",
        "If a size feels too snug or loose, message us on WhatsApp within 7 days for a size exchange.",
      ],
      banglaTerms: "চুড়ি (Churi) · রেশমি চুড়ি (Silk Thread Churi) · চুড়ির সাইজ ২-৪ / ২-৬ / ২-৮",
    },
  },
  {
    slug: "earrings",
    name: "Earrings",
    count: "3 Designs",
    image: "https://cdn.shopify.com/s/files/1/0693/0402/5136/files/Kashmiri-A.png?v=1787068080",
    blurb: "Kashmiri-inspired jhumkas and filigree bell earrings with hypoallergenic finishes.",
    buyerGuide: {
      heading: "How to Choose Jhumka & Statement Earrings",
      intro:
        "Oxidized silver-tone jhumkas with ghungroo drops pair effortlessly with sarees, kurtis, and festive cotton or jamdani outfits. Our earrings feature a hypoallergenic, anti-tarnish finish and are covered by our 6-month warranty.",
      tips: [
        "Statement Kashmiri Jhumkas: Larger crescent or peacock silhouettes made for weddings, holud, and festive wear.",
        "Bell Jhumkas: Lighter everyday-to-festive option available across multiple gemstone colorways.",
        "Store separately in a dry pouch to protect oxidized detailing and stone settings.",
      ],
      banglaTerms: "কানের দুল (Earrings) · ঝুমকা (Jhumka) · কাশ্মীরি ঝুমকা (Kashmiri Jhumka)",
    },
  },
  {
    slug: "more",
    name: "Lifestyle & More",
    count: "2 Designs",
    image: "https://cdn.shopify.com/s/files/1/0693/0402/5136/files/PINK-CART.png?v=1784728682",
    blurb: "Compact UV-protective folding umbrellas, ambient bedside lamps, and practical lifestyle items.",
    buyerGuide: {
      heading: "Choosing Practical Lifestyle Accessories",
      intro:
        "Our Lifestyle & More collection brings together everyday essentials selected for Bangladesh weather and home spaces — including compact UV-blocking folding umbrellas with reinforced frames and rechargeable ambient night lamps. Each piece is inspected before dispatch and backed by a 7-day exchange.",
      tips: [
        "Compact UV Umbrella: Folds small enough for commuter totes while shading from sun and monsoon rain.",
        "Ambient Lamps: Gift-ready bedside lighting options with gentle warm glow settings.",
        "All lifestyle orders qualify for Cash on Delivery across all 64 districts.",
      ],
      banglaTerms: "ছাতা (Folding Umbrella) · নাইট ল্যাম্প (Bedside Lamp) · গিফট আইটেম (Gift Items)",
    },
  },
];

export const COLOR_FILTER_SWATCHES = [
  { id: "gold", name: "Radiant Gold", hex: "#D4AF37" },
  { id: "silver", name: "Antique / Bright Silver", hex: "#E0E0E0" },
  { id: "pink", name: "Blush Pink", hex: "#E8A5B8" },
  { id: "blue", name: "Sky / Royal Blue", hex: "#002366" },
  { id: "purple", name: "Imperial Amethyst", hex: "#582F72" },
  { id: "green", name: "Jade / Emerald Green", hex: "#1A5632" },
  { id: "black", name: "Midnight Black", hex: "#1A1A1A" },
  { id: "ivory", name: "Pristine Ivory", hex: "#FFFFF0" },
];
