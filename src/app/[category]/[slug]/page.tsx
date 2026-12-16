import React, { cache } from 'react';
import { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getProductBySlug } from '@/app/actions/productActions';
import { prisma } from '@/lib/db';
import { PRODUCTS } from '@/data/catalogue';
import { Product, ProductCategory } from '@/types';
import ProductDetailClient from '@/components/pdp/ProductDetailClient';
import { getTrustPolicyRecord } from '@/app/actions/trustPolicyActions';
import { resolveTrustPolicy } from '@/lib/trustPolicies';
import { getApprovedProductReviews } from '@/app/actions/reviewActions';
import { buildPageMetadata } from '@/lib/seo';
import { resolveCanonicalProductPricing, isProductAvailable } from '@/lib/productPricing';
import { buildProductJsonLd, buildBreadcrumbJsonLd } from '@/lib/jsonLd';
import { STORE_CONFIG } from '@/lib/storeConfig';

const getCachedProductBySlug = cache(getProductBySlug);

export const dynamicParams = true;
export const revalidate = 300;

export async function generateStaticParams() {
  try {
    if (process.env.DATABASE_URL) {
      const dbProducts = await prisma.product.findMany({
        where: { isHidden: false },
        select: { category: true, slug: true },
      });
      if (dbProducts && dbProducts.length > 0) {
        return dbProducts.map((p) => ({
          category: p.category,
          slug: p.slug,
        }));
      }
    }
  } catch (error) {
    console.warn('[generateStaticParams] DB query failed, falling back to static catalogue:', error);
  }
  return PRODUCTS.filter((p) => !p.isHidden).map((p) => ({
    category: p.category,
    slug: p.slug,
  }));
}

interface ProductPageProps {
  params: Promise<{
    category: string;
    slug: string;
  }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getCachedProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const { sellingPrice } = resolveCanonicalProductPricing(product);
  const available = isProductAvailable(product);
  const cleanTagline = product.tagline ? `${product.tagline.trim().replace(/\.$/, '')}. ` : '';
  const description = `${cleanTagline}Available at Adorous Fashion in Bangladesh with Cash on Delivery. Price: ৳${sellingPrice}.`;

  return buildPageMetadata({
    title: product.name,
    description,
    path: `/${product.category}/${product.slug}`,
    image: product.featuredImage,
    imageAlt: `${product.name} Still Life Photography`,
    other: {
      'product:price:amount': String(sellingPrice),
      'product:price:currency': 'BDT',
      'product:availability': available ? 'in stock' : 'out of stock',
      'product:condition': 'new',
      'product:brand': 'Adorous Fashion',
      'product:retailer_item_id': product.id,
    },
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { category, slug } = await params;
  if (category.toLowerCase() === 'umbrellas') {
    redirect(`/more/${slug}`);
  }
  const productDb = await getCachedProductBySlug(slug, false);

  if (productDb && (productDb.slug !== slug || productDb.category.toLowerCase() !== category.toLowerCase())) {
    redirect(`/${productDb.category}/${productDb.slug}`);
  }

  const categoryMatches =
    productDb &&
    (productDb.category.toLowerCase() === category.toLowerCase() ||
      (category.toLowerCase() === 'more' && productDb.category.toLowerCase() === 'umbrellas') ||
      (category.toLowerCase() === 'umbrellas' && productDb.category.toLowerCase() === 'more'));

  if (!productDb || !categoryMatches) {
    notFound();
  }
  
  const product = {
    ...productDb,
    category: productDb.category as ProductCategory,
    sizes: Array.isArray((productDb as any).sizes) ? ((productDb as any).sizes as string[]) : [],
    description: productDb.description ?? "",
    tagline: productDb.tagline ?? "",
    originalPrice: productDb.originalPrice ?? undefined,
    discountEnabled: (productDb as any).discountEnabled !== false,
    featuredRank: productDb.featuredRank ?? 999,
    details: productDb.details.map(d => d.text),
    piecesIncluded: productDb.piecesIncluded.map(pi => pi.text),
    galleryImages: productDb.galleryImages.map(gi => gi.url),
    seoKeywords: productDb.seoKeywords ? productDb.seoKeywords.split(',') : []
  };

  // Dynamic stock, expiration, and real verified review aggregation
  const isInStock = isProductAvailable(product);
  // Real verified buyer reviews & JSON-LD structured data
  const productReviews = await getApprovedProductReviews(product.id);
  const jsonLd = buildProductJsonLd(product, productReviews);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', url: STORE_CONFIG.siteUrl },
    { name: product.categoryLabel || product.category, url: `${STORE_CONFIG.siteUrl}/${product.category}` },
    { name: product.name, url: `${STORE_CONFIG.siteUrl}/${product.category}/${product.slug}` },
  ]);

  // Similar / Pairing recommendations:
  // If sold out, prioritize same-category IN-STOCK alternatives so shoppers see immediate replacements.
  let pairsWellWith: Product[] = [];
  const mapRecommendation = (p: any): Product => ({
    ...p,
    category: p.category as ProductCategory,
    sizes: Array.isArray(p.sizes) ? (p.sizes as string[]) : [],
    description: p.description ?? '',
    tagline: p.tagline ?? '',
    originalPrice: p.originalPrice ?? undefined,
    discountEnabled: p.discountEnabled !== false,
    featuredRank: p.featuredRank ?? 999,
    details: (p.details || []).map((d: any) => (typeof d === 'string' ? d : d.text)),
    piecesIncluded: (p.piecesIncluded || []).map((pi: any) => (typeof pi === 'string' ? pi : pi.text)),
    galleryImages: (p.galleryImages || []).map((gi: any) => (typeof gi === 'string' ? gi : gi.url)),
    seoKeywords: p.seoKeywords
      ? (typeof p.seoKeywords === 'string' ? p.seoKeywords.split(',') : p.seoKeywords)
      : [],
    colorways: (p.colorways || []).map((cw: any) => ({
      id: cw.colorId || cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: cw.inStock ?? true,
      image: cw.image || null,
    })),
  });

  try {
    if (!isInStock) {
      const sameCategoryInStock = await prisma.product.findMany({
        where: {
          category: product.category,
          isHidden: false,
          inStock: true,
          id: { not: product.id },
          OR: [{ stockQty: null }, { stockQty: { gt: 0 } }],
        },
        take: 4,
        include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
        orderBy: { featuredRank: 'asc' },
      });
      pairsWellWith = sameCategoryInStock.map(mapRecommendation);
    }

    if (pairsWellWith.length < 4) {
      const excludeIds = [product.id, ...pairsWellWith.map((x) => x.id)];
      const crossCategory = await prisma.product.findMany({
        where: {
          category: { not: product.category },
          isHidden: false,
          inStock: true,
          id: { notIn: excludeIds },
        },
        take: 4 - pairsWellWith.length,
        include: { colorways: true, galleryImages: true, details: true, piecesIncluded: true },
        orderBy: { featuredRank: 'asc' },
      });
      pairsWellWith = [...pairsWellWith, ...crossCategory.map(mapRecommendation)];
    }
  } catch {
    pairsWellWith = PRODUCTS.filter(
      (p) => (isInStock ? p.category !== product.category : p.category === product.category && isProductAvailable(p)) && p.id !== product.id
    ).slice(0, 4);
  }
  // Resolve dynamic trust, guarantee & exchange policy for this category & piece
  const [categoryPolicy, globalPolicy] = await Promise.all([
    getTrustPolicyRecord(product.category),
    getTrustPolicyRecord('global'),
  ]);
  const resolvedTrustPolicy = resolveTrustPolicy(product, categoryPolicy, globalPolicy);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ProductDetailClient
        product={product}
        pairsWellWith={pairsWellWith}
        trustPolicy={resolvedTrustPolicy}
        initialReviews={productReviews}
      />
    </>
  );
}
