import React from 'react';
import { Metadata } from 'next';
import { getAllProducts } from '@/app/actions/productActions';
import { getPageOrdering } from '@/app/actions/productOrderingActions';
import { ProductCategory, Product } from '@/types';
import ShopClient from '@/components/shop/ShopClient';
import { buildPageMetadata } from '@/lib/seo';

export const revalidate = 300;

interface ShopPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ searchParams }: ShopPageProps): Promise<Metadata> {
  const params = searchParams ? await searchParams : {};
  const hasFilterOrSearch = Boolean(
    params.q || params.filter || params.category || params.color || params.sort || params.inStock
  );

  return buildPageMetadata({
    title: 'The Full Collection',
    description:
      'Explore the full Adorous Fashion collection of fine jewelry sets, churi bangles, PU leather and tweed ladies\' bags, earrings, and lifestyle accessories in Bangladesh.',
    path: '/shop',
    canonicalPath: '/shop',
    noindex: hasFilterOrSearch,
  });
}

export default async function ShopPage() {
  const [productsDb, orderingSettings] = await Promise.all([
    getAllProducts(),
    getPageOrdering('shop-all'),
  ]);

  const initialProducts: Product[] = productsDb.map((p) => ({
    ...p,
    category: p.category as ProductCategory,
    sizes: Array.isArray((p as any).sizes) ? ((p as any).sizes as string[]) : [],
    description: p.description ?? '',
    tagline: p.tagline ?? '',
    originalPrice: p.originalPrice ?? undefined,
    discountEnabled: (p as any).discountEnabled !== false,
    featuredRank: p.featuredRank ?? 999,
    details: p.details.map((d: any) => (typeof d === 'string' ? d : d.text)),
    piecesIncluded: p.piecesIncluded.map((pi: any) => (typeof pi === 'string' ? pi : pi.text)),
    galleryImages: p.galleryImages.map((gi: any) => (typeof gi === 'string' ? gi : gi.url)),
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
  }));

  // If manual order is specified, sort initialProducts on the server
  if (orderingSettings.sortOrder === 'manual' && orderingSettings.manualOrder.length > 0) {
    const orderMap = new Map(orderingSettings.manualOrder.map((id, idx) => [id, idx]));
    initialProducts.sort((a, b) => {
      const aIdx = orderMap.get(a.id) ?? orderMap.get(a.slug) ?? 9999;
      const bIdx = orderMap.get(b.id) ?? orderMap.get(b.slug) ?? 9999;
      return aIdx - bIdx;
    });
  }

  const shopJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': 'https://adorousfashion.store/shop#webpage',
        url: 'https://adorousfashion.store/shop',
        name: 'The Full Collection | Adorous Fashion',
        description: 'Explore the complete boutique collection of South Asian bridal and party jewelry, handcrafted velvet bangles, luxury bags, and accessories.',
        isPartOf: {
          '@id': 'https://adorousfashion.store/#website',
        },
      },
      {
        '@type': 'ItemList',
        '@id': 'https://adorousfashion.store/shop#itemlist',
        name: 'Adorous Fashion Catalogue',
        numberOfItems: initialProducts.length,
        itemListElement: initialProducts.map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: p.name,
          url: `https://adorousfashion.store/${p.category}/${p.slug}`,
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(shopJsonLd) }}
      />
      <ShopClient initialProducts={initialProducts} initialOrdering={orderingSettings} />
    </>
  );
}
