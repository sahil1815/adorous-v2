import React, { Suspense } from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { decrypt } from '@/lib/session';
import { getProductBySlug } from '@/app/actions/productActions';
import { prisma } from '@/lib/db';
import { PRODUCTS } from '@/data/catalogue';
import { Product, ProductCategory } from '@/types';
import ProductDetailClient from '@/components/pdp/ProductDetailClient';
import { getTrustPolicyRecord } from '@/app/actions/trustPolicyActions';
import { resolveTrustPolicy } from '@/lib/trustPolicies';
import { EyeOff } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Atelier Admin Preview',
  robots: {
    index: false,
    follow: false,
  },
};

interface PreviewPageProps {
  params: Promise<{
    category: string;
    slug: string;
  }>;
}

export default async function AdminProductPreviewPage({ params }: PreviewPageProps) {
  const { slug } = await params;

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get('adorous_admin_session')?.value;
  const session = sessionToken ? await decrypt(sessionToken) : null;
  if (!session) {
    notFound();
  }

  const productDb = await getProductBySlug(slug, true);
  if (!productDb) {
    notFound();
  }

  const product: Product = {
    ...productDb,
    category: productDb.category as ProductCategory,
    sizes: Array.isArray((productDb as any).sizes) ? ((productDb as any).sizes as string[]) : [],
    description: productDb.description ?? '',
    tagline: productDb.tagline ?? '',
    originalPrice: productDb.originalPrice ?? undefined,
    discountEnabled: (productDb as any).discountEnabled !== false,
    featuredRank: productDb.featuredRank ?? 999,
    details: productDb.details.map((d: any) => (typeof d === 'string' ? d : d.text)),
    piecesIncluded: productDb.piecesIncluded.map((pi: any) => (typeof pi === 'string' ? pi : pi.text)),
    galleryImages: productDb.galleryImages.map((gi: any) => (typeof gi === 'string' ? gi : gi.url)),
    seoKeywords: productDb.seoKeywords
      ? (typeof productDb.seoKeywords === 'string' ? productDb.seoKeywords.split(',') : productDb.seoKeywords)
      : [],
    colorways: (productDb.colorways || []).map((cw: any) => ({
      id: cw.colorId || cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: cw.inStock ?? true,
      image: cw.image || null,
    })),
  };

  let pairsWellWith: Product[] = [];
  try {
    const pairingsDb = await prisma.product.findMany({
      where: {
        category: { not: product.category },
        isHidden: false,
        id: { not: product.id },
      },
      take: 4,
      include: {
        colorways: true,
        galleryImages: true,
        details: true,
        piecesIncluded: true,
      },
      orderBy: { featuredRank: 'asc' },
    });

    pairsWellWith = pairingsDb.map((p) => ({
      ...p,
      category: p.category as ProductCategory,
      sizes: Array.isArray((p as any).sizes) ? ((p as any).sizes as string[]) : [],
      description: p.description ?? '',
      tagline: p.tagline ?? '',
      originalPrice: p.originalPrice ?? undefined,
      discountEnabled: (p as any).discountEnabled !== false,
      featuredRank: p.featuredRank ?? 999,
      details: p.details.map((d: any) => d.text),
      piecesIncluded: p.piecesIncluded.map((pi: any) => pi.text),
      galleryImages: p.galleryImages.map((gi: any) => gi.url),
      seoKeywords: p.seoKeywords ? p.seoKeywords.split(',') : [],
      colorways: (p.colorways || []).map((cw: any) => ({
        id: cw.colorId || cw.id,
        name: cw.name,
        hex: cw.hex,
        inStock: cw.inStock ?? true,
        image: cw.image || null,
      })),
    }));
  } catch {
    pairsWellWith = PRODUCTS.filter((p) => p.category !== product.category && p.id !== product.id).slice(0, 4);
  }

  const [categoryPolicy, globalPolicy] = await Promise.all([
    getTrustPolicyRecord(product.category),
    getTrustPolicyRecord('global'),
  ]);
  const resolvedTrustPolicy = resolveTrustPolicy(product, categoryPolicy, globalPolicy);

  return (
    <>
      <div className="bg-amber-950/90 border-b border-amber-500/40 text-amber-200 text-xs py-2.5 px-4 text-center font-medium flex items-center justify-center gap-2 sticky top-0 z-50 backdrop-blur-xs shadow-md">
        <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          <strong>Atelier Admin Preview:</strong>{' '}
          {product.isHidden
            ? 'This piece is currently hidden from customers on the live storefront.'
            : 'Previewing live storefront piece.'}
        </span>
      </div>
      <Suspense fallback={<div className="min-h-screen bg-paper flex items-center justify-center text-xs text-text-muted">Loading preview...</div>}>
        <ProductDetailClient
          product={product}
          pairsWellWith={pairsWellWith}
          trustPolicy={resolvedTrustPolicy}
        />
      </Suspense>
    </>
  );
}
