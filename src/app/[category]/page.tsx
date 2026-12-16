import React, { Suspense, cache } from 'react';
import { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { CATEGORIES } from '@/data/catalogue';
import { getProductsByCategory } from '@/app/actions/productActions';
import { getCategoryHeroSettings } from '@/app/actions/categoryHeroActions';
import { getPageOrdering } from '@/app/actions/productOrderingActions';
import { ProductCategory } from '@/types';
import CategoryPageClient from '@/components/category/CategoryPageClient';
import { buildPageMetadata } from '@/lib/seo';
import { buildCategoryJsonLd } from '@/lib/jsonLd';

const getCachedCategoryHeroSettings = cache(getCategoryHeroSettings);

interface CategoryPageProps {
  params: Promise<{
    category: string;
  }>;
}

export const revalidate = 300;

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category } = await params;
  const cat = CATEGORIES.find((c) => c.slug === category);

  if (!cat) {
    notFound();
  }

  const heroSetting = await getCachedCategoryHeroSettings(category);
  const heroImage = heroSetting?.heroImage || cat.image;

  return buildPageMetadata({
    title: `${cat.name} Collection`,
    description: `${cat.blurb} Available with Cash on Delivery across all 64 districts in Bangladesh.`,
    path: `/${cat.slug}`,
    image: heroImage,
    imageAlt: `${cat.name} Collection Still Life`,
  });
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { category } = await params;
  if (category.toLowerCase() === 'umbrellas') {
    redirect('/more');
  }
  const cat = CATEGORIES.find((c) => c.slug === category);

  if (!cat) {
    notFound();
  }
  const [categoryProductsDb, heroSetting, orderingSetting] = await Promise.all([
    getProductsByCategory(category),
    getCachedCategoryHeroSettings(category),
    getPageOrdering(`category-${category}`),
  ]);
  const heroImage = heroSetting?.heroImage || cat.image;
  
  // Transform DB product to match the frontend type
  const categoryProducts = categoryProductsDb.map(p => ({
    ...p,
    category: p.category as ProductCategory,
    sizes: Array.isArray((p as any).sizes) ? ((p as any).sizes as string[]) : [],
    description: p.description ?? "",
    tagline: p.tagline ?? "",
    originalPrice: p.originalPrice ?? undefined,
    discountEnabled: (p as any).discountEnabled !== false,
    featuredRank: p.featuredRank ?? 999,
    details: p.details.map(d => d.text),
    piecesIncluded: p.piecesIncluded.map(pi => pi.text),
    galleryImages: p.galleryImages.map(gi => gi.url),
    seoKeywords: p.seoKeywords ? p.seoKeywords.split(',') : [],
    colorways: (p.colorways || []).map((cw: any) => ({
      id: cw.colorId || cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: cw.inStock ?? true,
      image: cw.image || null,
    })),
  }));

  // If manual order exists in database, sort categoryProducts on the server
  if (orderingSetting.sortOrder === 'manual' && orderingSetting.manualOrder.length > 0) {
    const orderMap = new Map(orderingSetting.manualOrder.map((id, idx) => [id, idx]));
    categoryProducts.sort((a, b) => {
      const aIdx = orderMap.get(a.id) ?? orderMap.get(a.slug) ?? 9999;
      const bIdx = orderMap.get(b.id) ?? orderMap.get(b.slug) ?? 9999;
      return aIdx - bIdx;
    });
  }

  const categoryJsonLd = buildCategoryJsonLd(cat, categoryProducts);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(categoryJsonLd) }}
      />
      <CategoryPageClient
        categorySlug={cat.slug}
        categoryName={cat.name}
        categoryBlurb={cat.blurb}
        categoryImage={heroImage}
        products={categoryProducts}
        initialOrdering={orderingSetting}
      />
    </>
  );
}
