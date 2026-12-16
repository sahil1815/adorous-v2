'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Product } from '@/types';
import { useInventory } from '@/context/InventoryContext';
import { useProductOrdering, PageOrdering } from '@/context/ProductOrderingContext';
import { useOrders } from '@/context/OrdersContext';
import { useReviews, isReviewForProduct } from '@/context/ReviewsContext';
import ProductCard from '@/components/ui/ProductCard';
import { CATEGORIES } from '@/data/catalogue';
import { isProductOutOfStock } from '@/lib/productStock';
import { canUseNextImage, getDisplayImageUrl } from '@/lib/imageOptimization';
import { ChevronDown, Truck, MessageCircle } from 'lucide-react';

interface CategoryPageClientProps {
  categorySlug: string;
  categoryName: string;
  categoryBlurb: string;
  categoryImage: string;
  products: Product[];
  initialOrdering?: PageOrdering;
}

export default function CategoryPageClient({
  categorySlug,
  categoryName,
  categoryBlurb,
  categoryImage,
  products: initialProducts,
  initialOrdering,
}: CategoryPageClientProps) {
  const { allProducts, getEffectiveProduct } = useInventory();
  const { getOrdering } = useProductOrdering();
  const { orders } = useOrders();
  const { reviews } = useReviews();
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'newest'>('featured');
  const [filterInStock, setFilterInStock] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);

  const dynamicCategoryProducts = allProducts
    .filter((p) => !p.isHidden && (p.category === categorySlug || (categorySlug === 'more' && p.category === 'umbrellas')))
    .map(getEffectiveProduct);
  const products = (dynamicCategoryProducts.length > 0
    ? dynamicCategoryProducts
    : (initialProducts || []).map(getEffectiveProduct)).filter((p) => !p.isHidden);

  // Get admin-configured ordering for this category
  const pageKey = `category-${categorySlug}`;
  const contextOrdering = getOrdering(pageKey);
  const adminOrdering =
    contextOrdering && contextOrdering.manualOrder && contextOrdering.manualOrder.length > 0
      ? contextOrdering
      : (initialOrdering || contextOrdering);

  // Build purchase count map from orders (for admin sort)
  const purchaseCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    orders.forEach((order) => {
      if (order.status === 'cancelled') return;
      order.items.forEach((item) => {
        counts.set(item.product.id, (counts.get(item.product.id) || 0) + item.quantity);
      });
    });
    return counts;
  }, [orders]);

  // Build average rating map from reviews (for admin sort)
  const avgRatingMap = useMemo(() => {
    const ratings = new Map<string, number>();
    products.forEach((p) => {
      const approved = reviews.filter((r) => isReviewForProduct(r, p) && r.status === 'approved');
      if (approved.length > 0) {
        ratings.set(p.id, approved.reduce((sum, r) => sum + r.rating, 0) / approved.length);
      } else {
        ratings.set(p.id, 0);
      }
    });
    return ratings;
  }, [products, reviews]);

  // Apply admin ordering to get the "featured" base order
  const adminSortedProducts = useMemo(() => {
    const list = [...products];
    switch (adminOrdering.sortOrder) {
      case 'manual': {
        if (adminOrdering.manualOrder.length > 0) {
          const orderMap = new Map<string, number>(
            adminOrdering.manualOrder.map((id: string, idx: number) => [id, idx])
          );
          list.sort((a, b) => {
            const aIdx: number = orderMap.get(a.id) ?? orderMap.get(a.slug) ?? 9999;
            const bIdx: number = orderMap.get(b.id) ?? orderMap.get(b.slug) ?? 9999;
            return aIdx - bIdx;
          });
        } else {
          list.sort((a, b) => a.featuredRank - b.featuredRank);
        }
        break;
      }
      case 'most-purchased':
        list.sort((a, b) => (purchaseCountMap.get(b.id) || 0) - (purchaseCountMap.get(a.id) || 0));
        break;
      case 'newest':
        list.sort((a, b) => {
          if (a.isNewDrop && !b.isNewDrop) return -1;
          if (!a.isNewDrop && b.isNewDrop) return 1;
          return a.featuredRank - b.featuredRank;
        });
        break;
      case 'oldest':
        list.sort((a, b) => {
          if (a.isNewDrop && !b.isNewDrop) return 1;
          if (!a.isNewDrop && b.isNewDrop) return -1;
          return b.featuredRank - a.featuredRank;
        });
        break;
      case 'best-rating':
        list.sort((a, b) => (avgRatingMap.get(b.id) || 0) - (avgRatingMap.get(a.id) || 0));
        break;
      default:
        list.sort((a, b) => a.featuredRank - b.featuredRank);
    }
    return list;
  }, [products, adminOrdering, purchaseCountMap, avgRatingMap]);

  // Extract unique colors available in this category
  const availableColors = useMemo(() => {
    const colorMap = new Map<string, { id: string; name: string; hex: string }>();
    products.forEach((p) => {
      (p.colorways || []).forEach((c) => {
        if (c?.hex && !colorMap.has(c.hex)) {
          colorMap.set(c.hex, c);
        }
      });
    });
    return Array.from(colorMap.values());
  }, [products]);

  // Filter and apply user-facing sort (customer sort overrides admin order for price/newest)
  const filteredProducts = useMemo(() => {
    let list = [...adminSortedProducts];

    if (filterInStock) {
      list = list.filter((p) => !isProductOutOfStock(p) && (p.colorways || []).some((c) => c.inStock));
    }

    if (selectedColor) {
      list = list.filter((p) => (p.colorways || []).some((c) => c?.hex === selectedColor));
    }

    // User-facing sort: "featured" uses the admin order (already applied above)
    if (sortBy === 'price-asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      list.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'newest') {
      list.sort((a, b) => (b.isNewDrop ? 1 : 0) - (a.isNewDrop ? 1 : 0));
    }
    // 'featured' → keep admin order

    return list;
  }, [adminSortedProducts, sortBy, filterInStock, selectedColor]);



  return (
    <div className="bg-paper min-h-screen">
      {/* Editorial Category Hero Header */}
      <section className="relative border-b border-line bg-[#F5F2EA] overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 md:py-16">
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-text-muted mb-4 tracking-wider uppercase">
            <Link href="/" className="hover:text-ink transition-colors">Home</Link>
            <span>/</span>
            <span className="text-ink font-medium">{categoryName}</span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3 sm:space-y-4">
              <span className="inline-block text-[11px] font-semibold tracking-[0.2em] text-gold-ink uppercase">
                Adorous · {categoryName}
              </span>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif text-ink font-normal tracking-tight">
                {categoryName}
              </h1>
              <p className="text-sm sm:text-base text-text-muted max-w-2xl leading-relaxed">
                {categoryBlurb}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-ink/80">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Curated Designs
                </span>
                <span className="hidden sm:inline text-line">|</span>
                <span className="inline-flex items-center gap-1 text-gold-ink font-medium">
                  <Truck className="w-3.5 h-3.5" />
                  Free Delivery on ৳2,000+ across all 64 districts
                </span>
              </div>
            </div>

            {/* Editorial Still-Life Thumbnail Showcase */}
            <div className="lg:col-span-5 relative">
              <div className="relative aspect-[16/9] sm:aspect-[21/9] lg:aspect-[4/3] rounded-[2px] overflow-hidden border border-line shadow-sm bg-stone">
                {(() => {
                  const safeCategoryImage = getDisplayImageUrl(categoryImage);
                  return !canUseNextImage(safeCategoryImage) ? (
                    <img
                      src={safeCategoryImage}
                      alt={`${categoryName} Still Life`}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <Image
                      src={safeCategoryImage}
                      alt={`${categoryName} Still Life`}
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 40vw"
                      className="object-cover object-center"
                    />
                  );
                })()}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 text-white text-[11px] font-medium tracking-wider flex items-center justify-between">
                  <span>Adorous Still Life Studio</span>
                  <span className="text-gold-light">Rajshahi, Bangladesh</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Sort Toolbar */}
      <div className="bg-paper border-b border-line py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          {/* Left: Swatches & In-Stock filter */}
          <div className="flex items-center flex-wrap gap-2 sm:gap-4">
            <span className="text-text-muted font-medium uppercase tracking-wider text-[11px] hidden sm:inline">
              Filter by Tone:
            </span>

            {/* Color Swatch Filters */}
            <div className="flex items-center space-x-1.5 overflow-x-auto py-1 max-w-full min-w-0">
              <button
                type="button"
                onClick={() => setSelectedColor(null)}
                className={`px-2.5 py-1 text-[11px] rounded-full border transition-all ${
                  selectedColor === null
                    ? 'border-ink bg-sand text-ink font-medium'
                    : 'border-line text-text-muted hover:border-ink/50'
                }`}
              >
                All
              </button>
              {availableColors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setSelectedColor(selectedColor === c.hex ? null : c.hex)}
                  className={`w-5 h-5 rounded-full border transition-all flex items-center justify-center ${
                    selectedColor === c.hex
                      ? 'border-ink scale-125 shadow-sm'
                      : 'border-black/20 hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                  aria-label={c.name}
                >
                  {selectedColor === c.hex && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shadow-xs" />
                  )}
                </button>
              ))}
            </div>

            <div className="h-4 w-[1px] bg-line hidden sm:block" />

            {/* In-Stock Toggle */}
            <label className="inline-flex items-center gap-2 cursor-pointer select-none text-ink">
              <input
                type="checkbox"
                checked={filterInStock}
                onChange={(e) => setFilterInStock(e.target.checked)}
                className="w-3.5 h-3.5 accent-gold cursor-pointer rounded-xs"
              />
              <span className="text-[11px] font-medium">In Stock Only</span>
            </label>
          </div>

          {/* Right: Sort Dropdown */}
          <div className="flex items-center justify-end">

            <div className="relative inline-flex items-center">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="appearance-none bg-paper border border-line pl-3 pr-8 py-1.5 text-xs text-ink font-medium focus:outline-none focus:border-gold cursor-pointer rounded-xs"
                aria-label="Sort products"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">New Drops First</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-text-muted absolute right-2.5 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {filteredProducts.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-line bg-sand/30 rounded-xs">
            <h2 className="font-serif text-2xl text-ink">No designs match your filter</h2>
            <p className="text-xs text-text-muted mt-2">Try clearing your color tone selection or in-stock toggle.</p>
            <button
              onClick={() => {
                setSelectedColor(null);
                setFilterInStock(false);
              }}
              className="mt-4 px-4 py-2 bg-gold text-ink text-xs font-semibold uppercase tracking-wider"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <section aria-label={`${categoryName} catalogue`}>
            <h2 className="sr-only">{categoryName} Products</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        )}


        {/* Category Buyer's Guide (AEO / GEO Helpful Content) */}
        {(() => {
          const catMeta = CATEGORIES.find((c) => c.slug === categorySlug);
          if (!catMeta?.buyerGuide) return null;
          const guide = catMeta.buyerGuide;
          return (
            <section
              aria-labelledby="category-buyer-guide"
              className="mt-12 bg-sand/30 border border-line p-6 sm:p-8 rounded-[2px] space-y-4"
            >
              <div className="space-y-1.5">
                <span className="text-[10px] font-semibold tracking-[0.2em] uppercase text-gold-ink">
                  Buyer&apos;s Guide
                </span>
                <h2 id="category-buyer-guide" className="font-serif text-xl sm:text-2xl text-ink font-medium">
                  {guide.heading}
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-ink/80 leading-relaxed max-w-3xl">
                {guide.intro}
              </p>
              <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-text-muted pt-1">
                {guide.tips.map((tip, idx) => (
                  <li key={idx} className="bg-paper border border-line p-3.5 rounded-[2px] leading-relaxed">
                    {tip}
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line/60 text-[11px] text-text-muted">
                <span>{guide.banglaTerms}</span>
                <div className="flex items-center gap-4 font-medium text-gold-deep">
                  {categorySlug === 'churi' && (
                    <Link href="/size-fit" className="hover:underline">
                      Churi Size Chart →
                    </Link>
                  )}
                  <Link href="/delivery-payment" className="hover:underline">
                    Delivery &amp; COD →
                  </Link>
                  <Link href="/returns-exchange" className="hover:underline">
                    7-Day Exchange &amp; Warranty →
                  </Link>
                </div>
              </div>
            </section>
          );
        })()}

        {/* WhatsApp Styling Assistance Banner */}
        <section className="mt-10 bg-[#FAF7F0] border border-line p-6 sm:p-10 rounded-[2px] flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <span className="text-[11px] font-semibold text-gold-ink tracking-wider uppercase">
              Personal Style Consultation
            </span>
            <h2 className="text-xl sm:text-2xl font-serif text-ink">
              Need help pairing {categoryName.toLowerCase()} with your saree or lehenga?
            </h2>
            <p className="text-xs text-text-muted max-w-xl">
              Send your outfit photo to Adorous Fashion on WhatsApp for colour-matching advice, churi sizing help, or delivery questions.
            </p>
          </div>

          <a
            href="https://wa.me/8801577731381?text=Hi%20Adorous%20Fashion,%20I%20would%20like%20styling%20advice%20for%20a%20bridal/festive%20outfit."
            target="_blank"
            rel="noopener noreferrer"
            className="px-6 py-3.5 bg-sand hover:bg-black text-gold-deep font-semibold text-xs tracking-wider uppercase rounded-xs transition-all flex items-center space-x-2 shrink-0 shadow-sm"
          >
            <MessageCircle className="w-4 h-4 text-emerald-400" />
            <span>Chat with Our Stylist</span>
          </a>
        </section>
      </main>
    </div>
  );
}
