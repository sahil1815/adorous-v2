'use server';

import { prisma } from '@/lib/db';
import { PRODUCTS } from '@/data/catalogue';
import { Product, BangleSetTier } from '@/types';
import { revalidatePath } from 'next/cache';
import { calculateSellingPrice, getProductDiscountStats, matchesDiscountRule, DiscountRuleOperator } from '@/lib/pricing';
import { verifyAdminSession } from '@/lib/adminAuth';

let productDiscountColumnReady = false;

async function ensureProductDiscountColumns(): Promise<void> {
  if (productDiscountColumnReady || !process.env.DATABASE_URL) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`Product\` ADD COLUMN \`discountEnabled\` BOOLEAN NOT NULL DEFAULT true`
    );
  } catch {}
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "discountEnabled" BOOLEAN NOT NULL DEFAULT true`
    );
  } catch {}
  productDiscountColumnReady = true;
}

// Helper to normalize colorway inStock flags against overall product stock & deduplicate details and images
function normalizeProductColorways<T extends { inStock?: boolean; stockQty?: number | null; colorways?: any[]; details?: any[]; galleryImages?: any[] }>(p: T): T {
  if (!p) return p;

  let details = p.details;
  if (Array.isArray(details)) {
    const seenDetails = new Set<string>();
    details = details.filter((item) => {
      const text = typeof item === 'string' ? item.trim() : (item?.text || '').trim();
      const key = text.toLowerCase();
      if (!key || seenDetails.has(key)) return false;
      seenDetails.add(key);
      return true;
    });
  }

  let galleryImages = p.galleryImages;
  if (Array.isArray(galleryImages)) {
    const seenImages = new Set<string>();
    galleryImages = galleryImages.filter((item) => {
      const url = typeof item === 'string' ? item.trim() : (item?.url || '').trim();
      const key = url.toLowerCase();
      if (!key || seenImages.has(key)) return false;
      seenImages.add(key);
      return true;
    });
  }

  const isProdInStock = (p.inStock ?? true) && (p.stockQty === null || p.stockQty === undefined || p.stockQty > 0);
  if (isProdInStock && Array.isArray(p.colorways) && p.colorways.length > 0) {
    const singleOrAllFalse = p.colorways.length === 1 || p.colorways.every((c: any) => !c.inStock);
    if (singleOrAllFalse) {
      return {
        ...p,
        details,
        galleryImages,
        colorways: p.colorways.map((cw: any) => ({ ...cw, inStock: true })),
      };
    }
  } else if ((p.inStock === false || p.stockQty === 0) && Array.isArray(p.colorways)) {
    return {
      ...p,
      details,
      galleryImages,
      colorways: p.colorways.map((cw: any) => ({ ...cw, inStock: false })),
    };
  }
  let setTiers = (p as any).setTiers;
  if (typeof setTiers === 'string') {
    try {
      setTiers = JSON.parse(setTiers);
    } catch {
      setTiers = [];
    }
  }

  return {
    ...p,
    discountEnabled: (p as any).discountEnabled !== false,
    details,
    galleryImages,
    setTiers: Array.isArray(setTiers) ? setTiers : [],
  };
}

// Helper to convert static Product to the shape expected by frontend PDP & Category pages
function toDbShape(product: Product) {
  const isProdInStock = (product.inStock ?? true) && ((product as any).stockQty === null || (product as any).stockQty === undefined || (product as any).stockQty > 0);
  const singleOrAllFalse = (product.colorways?.length || 0) <= 1 || (product.colorways || []).every((c) => !c.inStock);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category,
    categoryLabel: product.categoryLabel,
    tagline: product.tagline ?? null,
    price: product.price,
    originalPrice: product.originalPrice ?? null,
    discount: (product as any).discount ?? null,
    discountType: (product as any).discountType ?? 'percent',
    discountEnabled: (product as any).discountEnabled !== false,
    description: product.description ?? null,
    complimentaryItem: product.complimentaryItem ?? null,
    badge: null,
    inStock: product.inStock ?? true,
    stockQty: (product as any).stockQty !== undefined ? (product as any).stockQty : null,
    isNewDrop: product.isNewDrop ?? false,
    isGiftPick: product.isGiftPick ?? false,
    isBestseller: product.isBestseller ?? false,
    featuredRank: product.featuredRank ?? null,
    featuredImage: product.featuredImage,
    seoKeywords: Array.isArray(product.seoKeywords) ? product.seoKeywords.join(',') : (product.seoKeywords ?? ''),
    isHidden: product.isHidden ?? false,
    sizes: (product as any).sizes || (product.category === 'churi' ? ['2-4 (57mm)', '2-6 (60mm)', '2-8 (64mm)'] : []),
    allowMultipleColors: (product as any).allowMultipleColors !== undefined ? (product as any).allowMultipleColors : true,
    allowMultipleSizes: Boolean((product as any).allowMultipleSizes),
    hasCustomNote: Boolean((product as any).hasCustomNote),
    customNotePrompt: (product as any).customNotePrompt ?? null,
    hasSetPricing: Boolean((product as any).hasSetPricing),
    setPricingBanner: (product as any).setPricingBanner ?? null,
    setTiers: Array.isArray((product as any).setTiers)
      ? (product as any).setTiers
      : (typeof (product as any).setTiers === 'string' ? JSON.parse((product as any).setTiers) : []),
    showSetPriceInButtons: Boolean((product as any).showSetPriceInButtons),
    actualPricePosition: (product as any).actualPricePosition || 'top',
    unitPriceHeaderPrompt: (product as any).unitPriceHeaderPrompt ?? null,
    hasCustomTrustPolicy: Boolean((product as any).hasCustomTrustPolicy),
    trustGuaranteeTitle: (product as any).trustGuaranteeTitle ?? null,
    trustGuaranteeText: (product as any).trustGuaranteeText ?? null,
    trustExchangeTitle: (product as any).trustExchangeTitle ?? null,
    trustExchangeText: (product as any).trustExchangeText ?? null,
    trustDeliveryTitle: (product as any).trustDeliveryTitle ?? null,
    trustDeliveryText: (product as any).trustDeliveryText ?? null,
    showTrustGuarantee: (product as any).showTrustGuarantee !== undefined ? (product as any).showTrustGuarantee : true,
    showTrustExchange: (product as any).showTrustExchange !== undefined ? (product as any).showTrustExchange : true,
    showTrustDelivery: (product as any).showTrustDelivery !== undefined ? (product as any).showTrustDelivery : true,
    details: (product.details || []).map((text, idx) => ({ id: `detail-${idx}`, text, productId: product.id })),
    piecesIncluded: (product.piecesIncluded || []).map((text, idx) => ({ id: `piece-${idx}`, text, productId: product.id })),
    colorways: (product.colorways || []).map((cw) => ({
      id: cw.id,
      colorId: cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: isProdInStock && singleOrAllFalse ? true : (cw.inStock ?? true),
      image: cw.image ?? null,
      productId: product.id,
    })),
    galleryImages: (product.galleryImages || []).map((url, idx) => ({ id: `img-${idx}`, url: typeof url === 'string' ? url : (url as any).url, productId: product.id })),
    createdAt: (product as any).createdAt
      ? ((product as any).createdAt instanceof Date ? (product as any).createdAt.toISOString() : String((product as any).createdAt))
      : new Date().toISOString(),
    updatedAt: (product as any).updatedAt
      ? ((product as any).updatedAt instanceof Date ? (product as any).updatedAt.toISOString() : String((product as any).updatedAt))
      : new Date().toISOString(),
  };
}

export async function getProductsByCategory(category: string, includeHidden = false) {
  const canViewHidden = includeHidden ? Boolean(await verifyAdminSession()) : false;
  try {
    const isMoreCategory = category.toLowerCase() === 'more';
    if (!process.env.DATABASE_URL) {
      return PRODUCTS.filter((p) => {
        const catMatch = p.category === category || (isMoreCategory && p.category === 'umbrellas');
        return catMatch && (canViewHidden || !p.isHidden);
      }).map(toDbShape);
    }
    const whereClause: any = isMoreCategory
      ? { category: { in: ['more', 'umbrellas'] } }
      : { category };
    if (!canViewHidden) {
      whereClause.isHidden = false;
    }
    const products = await prisma.product.findMany({
      where: whereClause,
      include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
      orderBy: [{ featuredRank: 'asc' }, { createdAt: 'asc' }],
    });
    return (products || []).map(normalizeProductColorways);
  } catch (error) {
    console.warn(`[getProductsByCategory] Falling back to static catalogue for category "${category}":`, error);
    const isMoreCategory = category.toLowerCase() === 'more';
    return PRODUCTS.filter((p) => {
      const catMatch = p.category === category || (isMoreCategory && p.category === 'umbrellas');
      return catMatch && (canViewHidden || !p.isHidden);
    }).map(toDbShape);
  }
}

export async function getProductBySlug(slug: string, allowHidden = false) {
  const canViewHidden = allowHidden ? Boolean(await verifyAdminSession()) : false;
  try {
    if (!process.env.DATABASE_URL) {
      const match = PRODUCTS.find((p) => p.slug === slug && (canViewHidden || !p.isHidden));
      if (match) return toDbShape(match);
      const cleanTarget = slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
      const fuzzy = PRODUCTS.find((p) => {
        if (!canViewHidden && p.isHidden) return false;
        const norm = p.slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
        return norm === cleanTarget || (cleanTarget.length > 8 && (norm.includes(cleanTarget) || cleanTarget.includes(norm)));
      });
      return fuzzy ? toDbShape(fuzzy) : null;
    }
    let product = await prisma.product.findUnique({
      where: { slug },
      include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
    });
    if (!product) {
      // Smart alias match for close URLs or dropped keywords (e.g. without -crystal-)
      const allActive = await prisma.product.findMany({
        where: canViewHidden ? {} : { isHidden: false },
        include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
      });
      const cleanTarget = slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
      const fuzzy = allActive.find((p) => {
        const norm = p.slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
        return norm === cleanTarget || (cleanTarget.length > 8 && (norm.includes(cleanTarget) || cleanTarget.includes(norm)));
      });
      if (fuzzy) product = fuzzy;
    }
    if (!product) return null;
    if (product.isHidden && !canViewHidden) return null;
    return normalizeProductColorways(product);
  } catch (error) {
    console.warn(`[getProductBySlug] Falling back to static catalogue for slug "${slug}":`, error);
    const match = PRODUCTS.find((p) => p.slug === slug && (canViewHidden || !p.isHidden));
    if (match) return toDbShape(match);
    const cleanTarget = slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
    const fuzzy = PRODUCTS.find((p) => {
      if (!canViewHidden && p.isHidden) return false;
      const norm = p.slug.toLowerCase().replace(/[-_]+/g, '').replace(/crystal|set|box|piece/g, '');
      return norm === cleanTarget || (cleanTarget.length > 8 && (norm.includes(cleanTarget) || cleanTarget.includes(norm)));
    });
    return fuzzy ? toDbShape(fuzzy) : null;
  }
}

export async function getAllProducts(
  includeHidden = false,
  orderByOption: 'featured' | 'newest' | 'oldest' = 'featured'
) {
  const canViewHidden = includeHidden ? Boolean(await verifyAdminSession()) : false;
  try {
    if (!process.env.DATABASE_URL) {
      const list = PRODUCTS.filter((p) => canViewHidden || !p.isHidden).map(toDbShape);
      if (orderByOption === 'newest') {
        return [...list].reverse();
      }
      return list;
    }
    const whereClause = canViewHidden ? {} : { isHidden: false };
    const orderByClause =
      orderByOption === 'newest'
        ? [{ createdAt: 'desc' as const }]
        : orderByOption === 'oldest'
        ? [{ createdAt: 'asc' as const }]
        : [{ featuredRank: 'asc' as const }, { createdAt: 'asc' as const }];

    const products = await prisma.product.findMany({
      where: whereClause,
      include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
      orderBy: orderByClause,
    });
    return (products || []).map(normalizeProductColorways);
  } catch (error) {
    console.warn('[getAllProducts] Database unavailable. Falling back to static catalogue:', error);
    const list = PRODUCTS.filter((p) => canViewHidden || !p.isHidden).map(toDbShape);
    if (orderByOption === 'newest') {
      return [...list].reverse();
    }
    return list;
  }
}

export async function getProductById(id: string) {
  try {
    if (process.env.DATABASE_URL) {
      const product = await prisma.product.findUnique({
        where: { id },
        include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
      });
      if (product) {
        if (product.isHidden && !(await verifyAdminSession())) return null;
        return normalizeProductColorways(product);
      }
    }
  } catch (error) {
    console.warn(`[getProductById] Error fetching product ${id} from DB:`, error);
  }

  // Fallback to static catalogue
  const staticProduct = PRODUCTS.find((p) => p.id === id);
  if (!staticProduct) return null;
  if (staticProduct.isHidden && !(await verifyAdminSession())) return null;
  return toDbShape(staticProduct);
}

export async function createProductAction(productData: Product) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: true, message: 'Saved to local storage fallback (No DATABASE_URL configured)' };
    }

    const cleanSlug = productData.slug.trim().toLowerCase();
    const existing = await prisma.product.findUnique({ where: { slug: cleanSlug } });
    if (existing) {
      return {
        success: false,
        error: `A piece with canonical URL slug "${cleanSlug}" already exists in the catalogue. Please use a unique title or slug.`,
      };
    }

    const discountEnabled = productData.discountEnabled !== false;
    const pricing = calculateSellingPrice(
      productData.originalPrice || productData.price,
      productData.discount,
      productData.discountType,
      discountEnabled
    );

    await ensureProductDiscountColumns();

    const created = await prisma.product.create({
      data: {
        id: productData.id || undefined,
        slug: cleanSlug,
        name: productData.name.trim(),
        category: productData.category,
        categoryLabel: productData.categoryLabel || 'Luxury Accessories',
        tagline: productData.tagline?.trim() || null,
        price: Math.round(pricing.sellingPrice),
        originalPrice:
          pricing.discountAmount > 0
            ? Math.round(pricing.comparePrice)
            : discountEnabled && !productData.discount && productData.originalPrice && productData.originalPrice > productData.price
            ? Math.round(Number(productData.originalPrice))
            : null,
        discount:
          productData.discount !== undefined && productData.discount !== null && Number(productData.discount) > 0
            ? Math.round(Number(productData.discount))
            : null,
        discountType: productData.discountType || 'percent',
        discountEnabled,
        description: productData.description?.trim() || null,
        complimentaryItem: productData.complimentaryItem?.trim() || null,
        featuredImage: productData.featuredImage,
        badge: productData.isNewDrop ? 'New Drop' : (productData.isBestseller ? 'Bestseller' : null),
        inStock: productData.inStock ?? true,
        stockQty: null,
        isNewDrop: productData.isNewDrop ?? false,
        isGiftPick: productData.isGiftPick ?? false,
        isBestseller: productData.isBestseller ?? false,
        featuredRank: productData.featuredRank ?? 1,
        isHidden: Boolean(productData.isHidden),
        sizes: Array.isArray(productData.sizes) ? productData.sizes : [],
        allowMultipleColors: productData.allowMultipleColors !== undefined ? productData.allowMultipleColors : true,
        allowMultipleSizes: Boolean(productData.allowMultipleSizes),
        hasCustomNote: Boolean(productData.hasCustomNote),
        customNotePrompt: productData.customNotePrompt?.trim() || null,
        hasSetPricing: Boolean((productData as any).hasSetPricing),
        setPricingBanner: (productData as any).setPricingBanner?.trim() || null,
        setTiers: Array.isArray((productData as any).setTiers) ? (productData as any).setTiers : [],
        showSetPriceInButtons: Boolean((productData as any).showSetPriceInButtons),
        actualPricePosition: (productData as any).actualPricePosition || 'top',
        unitPriceHeaderPrompt: (productData as any).unitPriceHeaderPrompt?.trim() || null,
        hasCustomTrustPolicy: Boolean(productData.hasCustomTrustPolicy),
        trustGuaranteeTitle: productData.trustGuaranteeTitle?.trim() || null,
        trustGuaranteeText: productData.trustGuaranteeText?.trim() || null,
        trustExchangeTitle: productData.trustExchangeTitle?.trim() || null,
        trustExchangeText: productData.trustExchangeText?.trim() || null,
        trustDeliveryTitle: productData.trustDeliveryTitle?.trim() || null,
        trustDeliveryText: productData.trustDeliveryText?.trim() || null,
        showTrustGuarantee: productData.showTrustGuarantee !== undefined ? productData.showTrustGuarantee : true,
        showTrustExchange: productData.showTrustExchange !== undefined ? productData.showTrustExchange : true,
        showTrustDelivery: productData.showTrustDelivery !== undefined ? productData.showTrustDelivery : true,
        seoKeywords: Array.isArray(productData.seoKeywords) ? productData.seoKeywords.join(',') : (productData.seoKeywords || ''),
        details: { create: (productData.details || []).map((text) => ({ text })) },
        piecesIncluded: { create: (productData.piecesIncluded || []).map((text) => ({ text })) },
        colorways: {
          create: (productData.colorways || []).map((cw) => {
            const isProdInStock = productData.inStock ?? true;
            const singleOrAllFalse =
              (productData.colorways?.length || 0) <= 1 ||
              (productData.colorways || []).every((c) => c.inStock === false);
            return {
              colorId: cw.id,
              name: cw.name,
              hex: cw.hex,
              inStock: isProdInStock && singleOrAllFalse ? true : (cw.inStock ?? true),
              image: cw.image || null,
            };
          }),
        },
        galleryImages: {
          create: (productData.galleryImages && productData.galleryImages.length > 0
            ? productData.galleryImages
            : [productData.featuredImage]
          ).map((url) => ({ url })),
        },
      },
      include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
    });

    revalidateCataloguePaths(new Set([productData.category]), [
      `/${productData.category}/${cleanSlug}`,
    ]);

    return { success: true, product: toDbShape(created as any) };
  } catch (error: any) {
    console.error('[createProductAction] Error saving product to database:', error);
    return { success: false, error: error?.message || 'Database error occurred while creating product' };
  }
}

export async function updateProductAction(
  id: string,
  productData: {
    name: string;
    slug: string;
    category: string;
    categoryLabel: string;
    tagline?: string;
    price?: number;
    originalPrice?: number;
    discount?: number | null;
    discountType?: 'percent' | 'flat' | null;
    discountEnabled?: boolean;
    description?: string;
    complimentaryItem?: string | null;
    featuredImage: string;
    isNewDrop: boolean;
    isBestseller: boolean;
    isGiftPick: boolean;
    inStock: boolean;
    isHidden?: boolean;
    seoKeywords: string[];
    details: string[];
    piecesIncluded: string[];
    colorways: { id: string; name: string; hex: string; inStock: boolean; image?: string }[];
    galleryImages: string[];
    sizes?: string[];
    allowMultipleColors?: boolean;
    allowMultipleSizes?: boolean;
    hasCustomNote?: boolean;
    customNotePrompt?: string | null;
    hasSetPricing?: boolean;
    setPricingBanner?: string | null;
    setTiers?: BangleSetTier[];
    showSetPriceInButtons?: boolean;
    actualPricePosition?: 'top' | 'after_set' | 'after_color' | 'after_quantity';
    unitPriceHeaderPrompt?: string | null;
    hasCustomTrustPolicy?: boolean;
    trustGuaranteeTitle?: string | null;
    trustGuaranteeText?: string | null;
    trustExchangeTitle?: string | null;
    trustExchangeText?: string | null;
    trustDeliveryTitle?: string | null;
    trustDeliveryText?: string | null;
    showTrustGuarantee?: boolean | null;
    showTrustExchange?: boolean | null;
    showTrustDelivery?: boolean | null;
  }
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: false, error: 'No DATABASE_URL configured' };
    }

    const cleanSlug = productData.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const conflicting = await prisma.product.findFirst({
      where: { slug: cleanSlug, NOT: { id } },
    });
    if (conflicting) {
      return { success: false, error: `Slug "${cleanSlug}" is already used by another product.` };
    }

    const discountEnabled = productData.discountEnabled !== false;
    const baseForCalc =
      productData.originalPrice && productData.originalPrice > (productData.price || 0)
        ? productData.originalPrice
        : productData.price || 0;
    const pricing = calculateSellingPrice(
      baseForCalc,
      productData.discount,
      productData.discountType,
      discountEnabled
    );
    const resolvedOriginalPrice =
      pricing.discountAmount > 0
        ? Math.round(pricing.comparePrice)
        : discountEnabled && !productData.discount && productData.originalPrice && productData.originalPrice > (productData.price || 0)
        ? Math.round(Number(productData.originalPrice))
        : null;
    const resolvedDiscountVal =
      productData.discount !== undefined && productData.discount !== null && Number(productData.discount) > 0
        ? Math.round(Number(productData.discount))
        : null;

    await ensureProductDiscountColumns();

    const isProdInStock = productData.inStock ?? true;
    const singleOrAllFalse =
      productData.colorways.length <= 1 ||
      productData.colorways.every((c) => c.inStock === false);
    const mappedColorways = productData.colorways.map((cw) => ({
      colorId: cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: isProdInStock && singleOrAllFalse ? true : (cw.inStock ?? true),
      image: cw.image || null,
    }));

    await prisma.$transaction([
      prisma.productDetail.deleteMany({ where: { productId: id } }),
      prisma.productPiece.deleteMany({ where: { productId: id } }),
      prisma.productColorway.deleteMany({ where: { productId: id } }),
      prisma.productGalleryImage.deleteMany({ where: { productId: id } }),
      prisma.product.upsert({
        where: { id },
        create: {
          id, // ensure we retain the catalogue ID if creating for the first time
          slug: cleanSlug,
          name: productData.name.trim(),
          category: productData.category,
          categoryLabel: productData.categoryLabel,
          tagline: productData.tagline?.trim() || null,
          price: Math.round(pricing.sellingPrice),
          originalPrice: resolvedOriginalPrice,
          discount: resolvedDiscountVal,
          discountType: productData.discountType || 'percent',
          discountEnabled,
          description: productData.description?.trim() || null,
          complimentaryItem: productData.complimentaryItem?.trim() || null,
          featuredImage: productData.featuredImage,
          badge: productData.isNewDrop ? 'New Drop' : (productData.isBestseller ? 'Bestseller' : null),
          inStock: productData.inStock,
          isNewDrop: productData.isNewDrop,
          isBestseller: productData.isBestseller,
          isGiftPick: productData.isGiftPick,
          isHidden: productData.isHidden ?? false,
          sizes: Array.isArray(productData.sizes) ? productData.sizes : [],
          allowMultipleColors: productData.allowMultipleColors !== undefined ? productData.allowMultipleColors : true,
          allowMultipleSizes: Boolean(productData.allowMultipleSizes),
          hasCustomNote: Boolean(productData.hasCustomNote),
          customNotePrompt: productData.customNotePrompt?.trim() || null,
          hasSetPricing: Boolean(productData.hasSetPricing),
          setPricingBanner: productData.setPricingBanner?.trim() || null,
          setTiers: (Array.isArray(productData.setTiers) ? productData.setTiers : []) as any,
          showSetPriceInButtons: Boolean(productData.showSetPriceInButtons),
          actualPricePosition: productData.actualPricePosition || 'top',
          unitPriceHeaderPrompt: productData.unitPriceHeaderPrompt?.trim() || null,
          hasCustomTrustPolicy: Boolean(productData.hasCustomTrustPolicy),
          trustGuaranteeTitle: productData.trustGuaranteeTitle?.trim() || null,
          trustGuaranteeText: productData.trustGuaranteeText?.trim() || null,
          trustExchangeTitle: productData.trustExchangeTitle?.trim() || null,
          trustExchangeText: productData.trustExchangeText?.trim() || null,
          trustDeliveryTitle: productData.trustDeliveryTitle?.trim() || null,
          trustDeliveryText: productData.trustDeliveryText?.trim() || null,
          showTrustGuarantee: productData.showTrustGuarantee !== undefined ? productData.showTrustGuarantee : true,
          showTrustExchange: productData.showTrustExchange !== undefined ? productData.showTrustExchange : true,
          showTrustDelivery: productData.showTrustDelivery !== undefined ? productData.showTrustDelivery : true,
          seoKeywords: productData.seoKeywords.join(','),
          details: { create: productData.details.map((text) => ({ text })) },
          piecesIncluded: { create: productData.piecesIncluded.map((text) => ({ text })) },
          colorways: {
            create: mappedColorways,
          },
          galleryImages: {
            create: (productData.galleryImages.length > 0
              ? productData.galleryImages
              : [productData.featuredImage]
            ).map((url) => ({ url })),
          },
        },
        update: {
          slug: cleanSlug,
          name: productData.name.trim(),
          category: productData.category,
          categoryLabel: productData.categoryLabel,
          tagline: productData.tagline?.trim() || null,
          price: Math.round(pricing.sellingPrice),
          originalPrice: resolvedOriginalPrice,
          discount: resolvedDiscountVal,
          discountType: productData.discountType || 'percent',
          discountEnabled,
          description: productData.description?.trim() || null,
          complimentaryItem: productData.complimentaryItem?.trim() || null,
          featuredImage: productData.featuredImage,
          badge: productData.isNewDrop ? 'New Drop' : (productData.isBestseller ? 'Bestseller' : null),
          inStock: productData.inStock,
          isNewDrop: productData.isNewDrop,
          isBestseller: productData.isBestseller,
          isGiftPick: productData.isGiftPick,
          isHidden: productData.isHidden !== undefined ? productData.isHidden : undefined,
          sizes: Array.isArray(productData.sizes) ? productData.sizes : [],
          allowMultipleColors: productData.allowMultipleColors !== undefined ? productData.allowMultipleColors : true,
          allowMultipleSizes: Boolean(productData.allowMultipleSizes),
          hasCustomNote: Boolean(productData.hasCustomNote),
          customNotePrompt: productData.customNotePrompt?.trim() || null,
          hasSetPricing: Boolean(productData.hasSetPricing),
          setPricingBanner: productData.setPricingBanner?.trim() || null,
          setTiers: (Array.isArray(productData.setTiers) ? productData.setTiers : []) as any,
          showSetPriceInButtons: Boolean(productData.showSetPriceInButtons),
          actualPricePosition: productData.actualPricePosition || 'top',
          unitPriceHeaderPrompt: productData.unitPriceHeaderPrompt?.trim() || null,
          hasCustomTrustPolicy: Boolean(productData.hasCustomTrustPolicy),
          trustGuaranteeTitle: productData.trustGuaranteeTitle?.trim() || null,
          trustGuaranteeText: productData.trustGuaranteeText?.trim() || null,
          trustExchangeTitle: productData.trustExchangeTitle?.trim() || null,
          trustExchangeText: productData.trustExchangeText?.trim() || null,
          trustDeliveryTitle: productData.trustDeliveryTitle?.trim() || null,
          trustDeliveryText: productData.trustDeliveryText?.trim() || null,
          showTrustGuarantee: productData.showTrustGuarantee !== undefined ? productData.showTrustGuarantee : true,
          showTrustExchange: productData.showTrustExchange !== undefined ? productData.showTrustExchange : true,
          showTrustDelivery: productData.showTrustDelivery !== undefined ? productData.showTrustDelivery : true,
          seoKeywords: productData.seoKeywords.join(','),
          details: { create: productData.details.map((text) => ({ text })) },
          piecesIncluded: { create: productData.piecesIncluded.map((text) => ({ text })) },
          colorways: {
            create: mappedColorways,
          },
          galleryImages: {
            create: (productData.galleryImages.length > 0
              ? productData.galleryImages
              : [productData.featuredImage]
            ).map((url) => ({ url })),
          },
        },
      }),
    ]);

    revalidateCataloguePaths(new Set([productData.category]), [
      `/${productData.category}/${cleanSlug}`,
    ]);

    return { success: true };
  } catch (error: any) {
    console.error('[updateProductAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to update product' };
  }
}

export async function updateStockAction(productIdOrSlug: string, stockQty: number | null) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) return { success: true };
    const inStock = stockQty === null || stockQty > 0;

    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
      include: { colorways: true },
    });

    if (!existing) {
      return { success: false, error: `Product "${productIdOrSlug}" not found in database.` };
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: { stockQty, inStock },
    });

    // Synchronize variant (colorway) inventory in database
    if (!inStock) {
      // If product as a whole is sold out (0 pcs), mark all variants sold out
      await prisma.productColorway.updateMany({
        where: { productId: existing.id },
        data: { inStock: false },
      });
    } else {
      // If product is marked in stock:
      // If single-variant product or if all variants were marked out of stock, mark them in stock
      const allVariantsOutOfStock =
        existing.colorways.length > 0 &&
        existing.colorways.every((c) => !c.inStock);

      if (existing.colorways.length === 1 || allVariantsOutOfStock) {
        await prisma.productColorway.updateMany({
          where: { productId: existing.id },
          data: { inStock: true },
        });
      }
    }

    try {
      revalidatePath('/admin/inventory');
      revalidatePath('/shop');
      revalidatePath(`/${existing.category}`);
      revalidatePath(`/${existing.category}/${existing.slug}`);
      revalidatePath('/');
    } catch {}

    return { success: true, inStock, stockQty };
  } catch (error: any) {
    console.error('[updateStockAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to update stock' };
  }
}

export async function deductStockAction(
  items: { productId: string | null; quantity: number }[]
) {
  try {
    if (!process.env.DATABASE_URL) return { success: true };
    const trackedItems = items.filter((i) => i.productId);
    if (trackedItems.length === 0) return { success: true };

    await prisma.$transaction(
      trackedItems.map((item) =>
        prisma.product.updateMany({
          where: { id: item.productId!, stockQty: { not: null, gt: 0 } },
          data: { stockQty: { decrement: item.quantity } },
        })
      )
    );

    // Mark any tracked products that hit 0 as sold out
    await prisma.product.updateMany({
      where: { stockQty: { lte: 0 }, NOT: { stockQty: null } },
      data: { inStock: false, stockQty: 0 },
    });

    return { success: true };
  } catch (error: any) {
    console.error('[deductStockAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to deduct stock' };
  }
}

export async function updateProductBadgesAction(
  productIdOrSlug: string,
  badges: { isNewDrop?: boolean; isBestseller?: boolean }
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) return { success: true };
    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
    });

    if (!existing) return { success: false, error: 'Product not found' };

    const isNewDrop = badges.isNewDrop !== undefined ? badges.isNewDrop : existing.isNewDrop;
    const isBestseller = badges.isBestseller !== undefined ? badges.isBestseller : existing.isBestseller;
    const badge = isNewDrop ? 'New Drop' : (isBestseller ? 'Bestseller' : null);

    await prisma.product.update({
      where: { id: existing.id },
      data: { isNewDrop, isBestseller, badge },
    });

    try {
      revalidatePath('/admin/inventory');
      revalidatePath('/shop');
      revalidatePath(`/${existing.category}`);
      revalidatePath(`/${existing.category}/${existing.slug}`);
    } catch {}

    return { success: true, isNewDrop, isBestseller };
  } catch (error: any) {
    console.error('[updateProductBadgesAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to update badges' };
  }
}

export async function updateProductPriceAction(
  productIdOrSlug: string,
  price: number,
  originalPrice?: number | null,
  discount?: number | null,
  discountType?: 'percent' | 'flat' | string | null,
  discountEnabled?: boolean
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) return { success: true };
    await ensureProductDiscountColumns();

    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
    });

    if (!existing) return { success: false, error: 'Product not found' };

    const finalDiscountEnabled = discountEnabled !== undefined ? Boolean(discountEnabled) : true;
    let finalPrice = Math.round(Number(price));
    let finalOriginalPrice: number | null = originalPrice !== undefined && originalPrice !== null ? Math.round(Number(originalPrice)) : null;
    let finalDiscount: number | null = discount !== undefined && discount !== null && Number(discount) > 0 ? Math.round(Number(discount)) : null;
    let finalDiscountType: string | null = (discountType as string) || (finalDiscount ? 'percent' : null);

    // If caller passed 4 args with (id, basePrice, discount, discountType):
    if (typeof discount === 'string' && (discount === 'percent' || discount === 'flat')) {
      const calc = calculateSellingPrice(price, originalPrice, discount as any, finalDiscountEnabled);
      finalPrice = calc.sellingPrice;
      finalOriginalPrice = calc.discountAmount > 0 ? calc.comparePrice : null;
      finalDiscount = originalPrice && Number(originalPrice) > 0 ? Math.round(Number(originalPrice)) : null;
      finalDiscountType = discount;
    } else if (finalDiscount !== null && finalDiscount > 0) {
      // If caller passed discount, calculate selling and compare price
      const base = finalOriginalPrice && finalOriginalPrice > finalPrice ? finalOriginalPrice : finalPrice;
      const calc = calculateSellingPrice(base, finalDiscount, (finalDiscountType as any) || 'percent', finalDiscountEnabled);
      finalPrice = calc.sellingPrice;
      finalOriginalPrice = calc.discountAmount > 0 ? calc.comparePrice : null;
    } else if (finalOriginalPrice && finalOriginalPrice > finalPrice) {
      // If originalPrice exists without discount, calculate discount percentage
      finalDiscount = Math.round(((finalOriginalPrice - finalPrice) / finalOriginalPrice) * 100);
      finalDiscountType = 'percent';
      if (!finalDiscountEnabled) {
        finalPrice = finalOriginalPrice;
        finalOriginalPrice = null;
      }
    } else if (!finalDiscountEnabled) {
      finalOriginalPrice = null;
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: {
        price: Math.round(finalPrice),
        originalPrice: finalOriginalPrice ? Math.round(finalOriginalPrice) : null,
        discount: finalDiscount !== null ? Math.round(finalDiscount) : null,
        discountType: finalDiscountType,
        discountEnabled: finalDiscountEnabled,
      },
    });

    try {
      revalidatePath('/admin/inventory');
      revalidatePath('/shop');
      revalidatePath('/');
      revalidatePath('/pricing');
      revalidatePath('/lookbook');
      revalidatePath('/collections');
      revalidatePath(`/${existing.category}`);
      revalidatePath(`/${existing.category}/${existing.slug}`);
    } catch {}

    return { success: true };
  } catch (error: any) {
    console.error('[updateProductPriceAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to update price' };
  }
}

export interface DiscountUpdateSummary {
  id: string;
  slug: string;
  price: number;
  originalPrice: number | null;
  discount: number | null;
  discountType: string | null;
  discountEnabled: boolean;
}

function revalidateCataloguePaths(categories: Set<string>, paths: string[]) {
  try {
    revalidatePath('/admin/inventory');
    revalidatePath('/shop');
    revalidatePath('/');
    revalidatePath('/pricing');
    revalidatePath('/lookbook');
    revalidatePath('/collections');
    for (const cat of categories) {
      if (cat) revalidatePath(`/${cat}`);
    }
    for (const p of paths) {
      if (p) revalidatePath(p);
    }
  } catch {}
}

export async function toggleProductDiscountAction(
  productIdOrSlug: string,
  discountEnabled: boolean
): Promise<{ success: boolean; product?: DiscountUpdateSummary; error?: string }> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: false, error: 'No DATABASE_URL configured' };
    }
    await ensureProductDiscountColumns();

    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
    });

    if (!existing) return { success: false, error: 'Product not found' };

    const stats = getProductDiscountStats(existing as any);
    if (!stats.hasConfiguredDiscount || !stats.resolvedDiscountValue) {
      return {
        success: false,
        error: 'This product does not have a discount value configured yet.',
      };
    }

    const calc = calculateSellingPrice(
      stats.basePrice,
      stats.resolvedDiscountValue,
      stats.resolvedDiscountType,
      discountEnabled
    );

    const nextPrice = Math.round(calc.sellingPrice);
    const nextOriginalPrice = calc.discountAmount > 0 ? Math.round(calc.comparePrice) : null;

    await prisma.product.update({
      where: { id: existing.id },
      data: {
        price: nextPrice,
        originalPrice: nextOriginalPrice,
        discount: stats.resolvedDiscountValue,
        discountType: stats.resolvedDiscountType,
        discountEnabled,
      },
    });

    revalidateCataloguePaths(new Set([existing.category]), [
      `/${existing.category}/${existing.slug}`,
    ]);

    return {
      success: true,
      product: {
        id: existing.id,
        slug: existing.slug,
        price: nextPrice,
        originalPrice: nextOriginalPrice,
        discount: stats.resolvedDiscountValue,
        discountType: stats.resolvedDiscountType,
        discountEnabled,
      },
    };
  } catch (error: any) {
    console.error('[toggleProductDiscountAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to toggle discount' };
  }
}

export interface BulkDiscountUpdateInput {
  action: 'pause' | 'resume' | 'clear';
  operator?: DiscountRuleOperator;
  thresholdPercent?: number;
  category?: string;
  productIds?: string[];
}

export async function bulkUpdateProductDiscountsAction(
  input: BulkDiscountUpdateInput
): Promise<{
  success: boolean;
  updatedCount?: number;
  updatedProducts?: DiscountUpdateSummary[];
  error?: string;
}> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: false, error: 'No DATABASE_URL configured' };
    }
    await ensureProductDiscountColumns();

    const whereClause: any = {};
    if (Array.isArray(input.productIds) && input.productIds.length > 0) {
      whereClause.id = { in: input.productIds };
    } else if (input.category && input.category !== 'all') {
      whereClause.category = input.category;
    }

    const candidates = await prisma.product.findMany({
      where: whereClause,
      select: {
        id: true,
        slug: true,
        category: true,
        price: true,
        originalPrice: true,
        discount: true,
        discountType: true,
        discountEnabled: true,
      },
    });

    const operator: DiscountRuleOperator = input.operator || 'all';
    const threshold = Math.max(0, Math.min(100, Number(input.thresholdPercent ?? 20)));
    const explicitIds = Array.isArray(input.productIds) && input.productIds.length > 0;

    const updates: Array<{
      id: string;
      slug: string;
      category: string;
      price: number;
      originalPrice: number | null;
      discount: number | null;
      discountType: string | null;
      discountEnabled: boolean;
    }> = [];

    for (const p of candidates) {
      const stats = getProductDiscountStats(p as any);

      if (!explicitIds) {
        const matchesRule = matchesDiscountRule(
          stats.effectiveDiscountPercent,
          stats.hasConfiguredDiscount,
          operator,
          threshold
        );
        if (!matchesRule) continue;
        if (input.action === 'pause' && !stats.discountEnabled) continue;
        if (input.action === 'resume' && stats.discountEnabled) continue;
      } else {
        if (input.action !== 'clear' && (!stats.hasConfiguredDiscount || !stats.resolvedDiscountValue)) {
          continue;
        }
        if (input.action === 'clear' && !stats.hasConfiguredDiscount) continue;
      }

      if (input.action === 'pause') {
        if (!stats.hasConfiguredDiscount || !stats.resolvedDiscountValue) continue;
        updates.push({
          id: p.id,
          slug: p.slug,
          category: p.category,
          price: stats.basePrice,
          originalPrice: null,
          discount: stats.resolvedDiscountValue,
          discountType: stats.resolvedDiscountType,
          discountEnabled: false,
        });
      } else if (input.action === 'resume') {
        if (!stats.hasConfiguredDiscount || !stats.resolvedDiscountValue) continue;
        const calc = calculateSellingPrice(
          stats.basePrice,
          stats.resolvedDiscountValue,
          stats.resolvedDiscountType,
          true
        );
        updates.push({
          id: p.id,
          slug: p.slug,
          category: p.category,
          price: Math.round(calc.sellingPrice),
          originalPrice: calc.discountAmount > 0 ? Math.round(calc.comparePrice) : null,
          discount: stats.resolvedDiscountValue,
          discountType: stats.resolvedDiscountType,
          discountEnabled: true,
        });
      } else if (input.action === 'clear') {
        updates.push({
          id: p.id,
          slug: p.slug,
          category: p.category,
          price: stats.basePrice,
          originalPrice: null,
          discount: null,
          discountType: 'percent',
          discountEnabled: true,
        });
      }
    }

    if (updates.length === 0) {
      return { success: true, updatedCount: 0, updatedProducts: [] };
    }

    await prisma.$transaction(
      updates.map((u) =>
        prisma.product.update({
          where: { id: u.id },
          data: {
            price: u.price,
            originalPrice: u.originalPrice,
            discount: u.discount,
            discountType: u.discountType,
            discountEnabled: u.discountEnabled,
          },
        })
      )
    );

    const categories = new Set<string>(updates.map((u) => u.category));
    const slugPaths = updates.map((u) => `/${u.category}/${u.slug}`);
    revalidateCataloguePaths(categories, slugPaths);

    return {
      success: true,
      updatedCount: updates.length,
      updatedProducts: updates.map((u) => ({
        id: u.id,
        slug: u.slug,
        price: u.price,
        originalPrice: u.originalPrice,
        discount: u.discount,
        discountType: u.discountType,
        discountEnabled: u.discountEnabled,
      })),
    };
  } catch (error: any) {
    console.error('[bulkUpdateProductDiscountsAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to run bulk discount update' };
  }
}

export async function deleteProductAction(productIdOrSlug: string) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: true };
    }

    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
    });

    if (!existing) {
      // Already non-existent in database
      return { success: true };
    }

    const realId = existing.id;

    // Safely remove child records and unlink order items
    await prisma.$transaction([
      prisma.productDetail.deleteMany({ where: { productId: realId } }),
      prisma.productPiece.deleteMany({ where: { productId: realId } }),
      prisma.productColorway.deleteMany({ where: { productId: realId } }),
      prisma.productGalleryImage.deleteMany({ where: { productId: realId } }),
      prisma.orderItem.updateMany({
        where: { productId: realId },
        data: { productId: null },
      }),
      prisma.product.delete({ where: { id: realId } }),
    ]);

    try {
      revalidatePath('/shop');
      revalidatePath('/');
      revalidatePath(`/${existing.category}`);
      revalidatePath(`/${existing.category}/${existing.slug}`);
      revalidatePath('/admin/inventory');
    } catch (revalErr) {
      console.warn('Revalidation warning:', revalErr);
    }

    return { success: true };
  } catch (error: any) {
    console.error('[deleteProductAction] Error deleting product:', error);
    return { success: false, error: error?.message || 'Failed to delete product from database' };
  }
}

export async function toggleProductCustomNoteAction(
  productIdOrSlug: string,
  hasCustomNote: boolean,
  customNotePrompt?: string | null
) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: true, hasCustomNote, customNotePrompt: customNotePrompt ?? null };
    }

    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
    });

    if (!existing) return { success: false, error: 'Product not found' };

    const updateData: { hasCustomNote: boolean; customNotePrompt?: string | null } = {
      hasCustomNote: Boolean(hasCustomNote),
    };
    if (customNotePrompt !== undefined) {
      updateData.customNotePrompt = customNotePrompt?.trim() || null;
    }

    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: updateData,
      select: {
        id: true,
        slug: true,
        name: true,
        category: true,
        hasCustomNote: true,
        customNotePrompt: true,
      },
    });

    revalidateCataloguePaths(new Set([updated.category]), [
      `/${updated.category}/${updated.slug}`,
    ]);

    return {
      success: true,
      productId: updated.id,
      productName: updated.name,
      hasCustomNote: updated.hasCustomNote,
      customNotePrompt: updated.customNotePrompt,
    };
  } catch (error: any) {
    console.error('[toggleProductCustomNoteAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to update custom instructions setting' };
  }
}

export interface CustomNoteUpdateSummary {
  id: string;
  slug: string;
  hasCustomNote: boolean;
  customNotePrompt: string | null;
}

export interface BulkCustomNoteUpdateInput {
  action: 'enable' | 'disable';
  category?: string;
  productIds?: string[];
  customNotePrompt?: string | null;
  overwriteExistingPrompts?: boolean;
}

export async function bulkUpdateCustomInstructionsAction(
  input: BulkCustomNoteUpdateInput
): Promise<{
  success: boolean;
  updatedCount?: number;
  updatedProducts?: CustomNoteUpdateSummary[];
  error?: string;
}> {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) {
      return { success: false, error: 'No DATABASE_URL configured' };
    }

    const whereClause: any = {};
    if (Array.isArray(input.productIds) && input.productIds.length > 0) {
      whereClause.id = { in: input.productIds };
    } else if (input.category && input.category !== 'all') {
      if (input.category === 'more') {
        whereClause.category = { in: ['more', 'umbrellas'] };
      } else {
        whereClause.category = input.category;
      }
    }

    const candidates = await prisma.product.findMany({
      where: whereClause,
      select: {
        id: true,
        slug: true,
        category: true,
        hasCustomNote: true,
        customNotePrompt: true,
      },
    });

    const targetEnabled = input.action === 'enable';
    const nextPromptValue =
      input.customNotePrompt !== undefined
        ? (input.customNotePrompt?.trim() || null)
        : undefined;

    const updates = candidates
      .map((p) => {
        let resolvedPrompt = p.customNotePrompt ?? null;
        if (targetEnabled && nextPromptValue !== undefined) {
          if (input.overwriteExistingPrompts || !p.customNotePrompt) {
            resolvedPrompt = nextPromptValue;
          }
        }
        const changed =
          Boolean(p.hasCustomNote) !== targetEnabled ||
          resolvedPrompt !== (p.customNotePrompt ?? null);
        if (!changed) return null;
        return {
          id: p.id,
          slug: p.slug,
          category: p.category,
          hasCustomNote: targetEnabled,
          customNotePrompt: resolvedPrompt,
        };
      })
      .filter((u): u is NonNullable<typeof u> => Boolean(u));

    if (updates.length === 0) {
      return { success: true, updatedCount: 0, updatedProducts: [] };
    }

    await prisma.$transaction(
      updates.map((u) =>
        prisma.product.update({
          where: { id: u.id },
          data: {
            hasCustomNote: u.hasCustomNote,
            customNotePrompt: u.customNotePrompt,
          },
        })
      )
    );

    const categories = new Set<string>(updates.map((u) => u.category));
    const slugPaths = updates.map((u) => `/${u.category}/${u.slug}`);
    revalidateCataloguePaths(categories, slugPaths);

    return {
      success: true,
      updatedCount: updates.length,
      updatedProducts: updates.map((u) => ({
        id: u.id,
        slug: u.slug,
        hasCustomNote: u.hasCustomNote,
        customNotePrompt: u.customNotePrompt,
      })),
    };
  } catch (error: any) {
    console.error('[bulkUpdateCustomInstructionsAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to bulk update custom instructions' };
  }
}

export async function toggleProductVisibilityAction(productIdOrSlug: string, isHidden: boolean) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) return { success: true, isHidden };
    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
    });

    if (!existing) return { success: false, error: 'Product not found' };

    await prisma.product.update({
      where: { id: existing.id },
      data: { isHidden },
    });

    try {
      revalidatePath('/admin/inventory');
      revalidatePath('/shop');
      revalidatePath('/');
      revalidatePath(`/${existing.category}`);
      revalidatePath(`/${existing.category}/${existing.slug}`);
      revalidatePath('/lookbook');
      revalidatePath('/collections');
    } catch (revalErr) {
      console.warn('Revalidation warning:', revalErr);
    }

    return { success: true, isHidden, productId: existing.id, productName: existing.name };
  } catch (error: any) {
    console.error('[toggleProductVisibilityAction] Error:', error);
    return { success: false, error: error?.message || 'Failed to toggle visibility' };
  }
}

export async function duplicateProductAction(productIdOrSlug: string) {
  const session = await verifyAdminSession();
  if (!session) {
    return { success: false, error: 'Unauthorized: Admin authentication required.' };
  }

  try {
    if (!process.env.DATABASE_URL) return { success: false, error: 'No database configured' };

    const original = await prisma.product.findFirst({
      where: {
        OR: [
          { id: productIdOrSlug },
          { slug: productIdOrSlug.trim().toLowerCase() },
        ],
      },
      include: { details: true, piecesIncluded: true, colorways: true, galleryImages: true },
    });

    if (!original) return { success: false, error: 'Original product not found' };

    // Generate unique slug
    let candidateSlug = `${original.slug}-copy`;
    let counter = 1;
    while (await prisma.product.findUnique({ where: { slug: candidateSlug } })) {
      counter++;
      candidateSlug = `${original.slug}-copy-${counter}`;
    }

    const newId = `prod-${candidateSlug}-${Date.now()}`;
    const newName = `${original.name} (Copy${counter > 1 ? ` ${counter}` : ''})`;

    const created = await prisma.product.create({
      data: {
        id: newId,
        slug: candidateSlug,
        name: newName,
        category: original.category,
        categoryLabel: original.categoryLabel,
        tagline: original.tagline,
        price: original.price,
        originalPrice: original.originalPrice,
        discount: (original as any).discount,
        discountType: (original as any).discountType,
        discountEnabled: (original as any).discountEnabled !== false,
        description: original.description,
        complimentaryItem: original.complimentaryItem,
        featuredImage: original.featuredImage,
        badge: original.badge,
        inStock: original.inStock,
        stockQty: original.stockQty,
        isNewDrop: true,
        isGiftPick: original.isGiftPick,
        isBestseller: false,
        featuredRank: 1,
        seoKeywords: original.seoKeywords,
        isHidden: false,
        sizes: (original as any).sizes ?? [],
        allowMultipleColors: original.allowMultipleColors,
        allowMultipleSizes: original.allowMultipleSizes,
        hasCustomNote: original.hasCustomNote,
        customNotePrompt: original.customNotePrompt,
        hasSetPricing: original.hasSetPricing,
        setPricingBanner: original.setPricingBanner,
        setTiers: (original as any).setTiers ?? [],
        showSetPriceInButtons: original.showSetPriceInButtons,
        actualPricePosition: original.actualPricePosition,
        unitPriceHeaderPrompt: original.unitPriceHeaderPrompt,
        details: {
          create: original.details.map((d) => ({ text: d.text })),
        },
        piecesIncluded: {
          create: original.piecesIncluded.map((p) => ({ text: p.text })),
        },
        colorways: {
          create: original.colorways.map((cw) => ({
            colorId: `cw-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            name: cw.name,
            hex: cw.hex,
            inStock: cw.inStock,
            image: cw.image,
          })),
        },
        galleryImages: {
          create: (original.galleryImages.length > 0 ? original.galleryImages : [{ url: original.featuredImage }]).map(
            (g) => ({ url: g.url })
          ),
        },
      },
      include: { details: true, piecesIncluded: true, colorways: true, galleryImages: true },
    });

    try {
      revalidatePath('/admin/inventory');
      revalidatePath('/shop');
      revalidatePath('/');
      revalidatePath(`/${original.category}`);
    } catch {}

    return { success: true, product: toDbShape(created as any) };
  } catch (error: any) {
    console.error('[duplicateProductAction] Error duplicating product:', error);
    return { success: false, error: error?.message || 'Failed to duplicate product' };
  }
}

export interface SyncedCartProduct {
  id: string;
  slug: string;
  name: string;
  category?: string;
  price: number;
  originalPrice: number | null;
  discount: number | null;
  discountType: string | null;
  discountEnabled: boolean;
  inStock: boolean;
  stockQty: number | null;
  hasCustomNote: boolean;
  customNotePrompt: string | null;
  featuredImage: string;
  colorways: Array<{
    id: string;
    colorId: string;
    name: string;
    hex: string;
    inStock: boolean;
    image: string | null;
  }>;
}

export async function syncCartProductsAction(
  items: Array<{ productId?: string; slug?: string }>
): Promise<{ success: boolean; products: SyncedCartProduct[] }> {
  try {
    const ids = Array.from(new Set((items || []).map((i) => i.productId).filter(Boolean))) as string[];
    const slugs = Array.from(new Set((items || []).map((i) => i.slug).filter(Boolean))) as string[];

    if (ids.length === 0 && slugs.length === 0) {
      return { success: true, products: [] };
    }

    if (process.env.DATABASE_URL) {
      const orClauses: any[] = [];
      if (ids.length > 0) orClauses.push({ id: { in: ids } });
      if (slugs.length > 0) orClauses.push({ slug: { in: slugs } });

      const dbProducts = await prisma.product.findMany({
        where: { OR: orClauses },
        include: { colorways: true },
      });

      const synced = dbProducts.map((p) => {
        const isOverallInStock = p.inStock && (p.stockQty === null || p.stockQty > 0);
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          category: p.category,
          price: Math.round(Number(p.price) || 0),
          originalPrice: p.originalPrice !== null && p.originalPrice !== undefined ? Math.round(Number(p.originalPrice)) : null,
          discount: p.discount !== null && p.discount !== undefined ? Math.round(Number(p.discount)) : null,
          discountType: p.discountType || 'percent',
          discountEnabled: (p as any).discountEnabled !== false,
          inStock: isOverallInStock,
          stockQty: p.stockQty,
          hasCustomNote: Boolean(p.hasCustomNote),
          customNotePrompt: p.customNotePrompt ?? null,
          featuredImage: p.featuredImage || '',
          colorways: (p.colorways || []).map((c) => ({
            id: c.id,
            colorId: c.colorId,
            name: c.name,
            hex: c.hex,
            inStock: c.inStock && isOverallInStock,
            image: c.image || null,
          })),
        };
      });

      return { success: true, products: synced };
    }

    // Fallback: static catalogue
    const staticMatches = PRODUCTS.filter((p) => ids.includes(p.id) || slugs.includes(p.slug));
    const synced = staticMatches.map((p) => {
      const isOverallInStock = p.inStock !== false && ((p as any).stockQty === null || (p as any).stockQty === undefined || (p as any).stockQty > 0);
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
        price: Math.round(Number(p.price) || 0),
        originalPrice: p.originalPrice ? Math.round(Number(p.originalPrice)) : null,
        discount: p.discount ? Math.round(Number(p.discount)) : null,
        discountType: p.discountType || 'percent',
        discountEnabled: (p as any).discountEnabled !== false,
        inStock: isOverallInStock,
        stockQty: (p as any).stockQty ?? null,
        hasCustomNote: Boolean(p.hasCustomNote),
        customNotePrompt: p.customNotePrompt ?? null,
        featuredImage: p.featuredImage || '',
        colorways: (p.colorways || []).map((c) => ({
          id: c.id,
          colorId: (c as any).colorId || c.id,
          name: c.name,
          hex: c.hex,
          inStock: c.inStock !== false && isOverallInStock,
          image: c.image || null,
        })),
      };
    });

    return { success: true, products: synced };
  } catch (error: any) {
    console.error('[syncCartProductsAction] Error syncing cart products:', error);
    return { success: false, products: [] };
  }
}


