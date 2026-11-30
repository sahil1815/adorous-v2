'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  useLandingPages,
  LandingPage,
  LandingPageCreateInput,
  SortOrder,
} from '@/context/LandingPagesContext';
import { useInventory } from '@/context/InventoryContext';
import { getAllProducts } from '@/app/actions/productActions';
import { PRODUCTS } from '@/data/catalogue';
import { Product, ProductCategory } from '@/types';
import { formatPrice } from '@/lib/formatPrice';
import {
  Plus,
  Copy,
  Check,
  Trash2,
  Power,
  ExternalLink,
  Edit2,
  FileText,
  Search,
  X,
  Link2,
  Eye,
  EyeOff,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  GripVertical,
  ArrowUpDown,
} from 'lucide-react';

function fromDbProduct(p: any): Product {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category as ProductCategory,
    categoryLabel: p.categoryLabel || 'Luxury Accessories',
    tagline: p.tagline || '',
    price: Number(p.price),
    originalPrice: p.originalPrice ? Number(p.originalPrice) : null,
    discount: p.discount !== null && p.discount !== undefined ? Number(p.discount) : null,
    discountType: p.discountType ?? null,
    discountEnabled: p.discountEnabled !== false,
    stockQty: p.stockQty ?? null,
    inStock: p.inStock ?? true,
    description: p.description || '',
    details: Array.isArray(p.details)
      ? p.details.map((d: any) => (typeof d === 'string' ? d : d.text))
      : [],
    piecesIncluded: Array.isArray(p.piecesIncluded)
      ? p.piecesIncluded.map((pi: any) => (typeof pi === 'string' ? pi : pi.text))
      : [],
    colorways: (p.colorways || []).map((cw: any) => ({
      id: cw.colorId || cw.id,
      name: cw.name,
      hex: cw.hex,
      inStock: cw.inStock ?? true,
      image: cw.image || null,
    })),
    sizes: p.sizes,
    featuredImage: p.featuredImage,
    galleryImages: Array.isArray(p.galleryImages)
      ? p.galleryImages.map((g: any) => (typeof g === 'string' ? g : g.url))
      : [p.featuredImage],
    isNewDrop: Boolean(p.isNewDrop),
    isGiftPick: Boolean(p.isGiftPick),
    isBestseller: Boolean(p.isBestseller),
    featuredRank: p.featuredRank ?? 999,
    seoKeywords:
      typeof p.seoKeywords === 'string'
        ? p.seoKeywords.split(',')
        : Array.isArray(p.seoKeywords)
        ? p.seoKeywords
        : [],
  };
}

/* ─── Slug helper ────────────────────────── */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 60);
}

export default function AdminLandingPagesPage() {
  const {
    pages,
    createPage,
    updatePage,
    deletePage,
    togglePageStatus,
    isSlugAvailable,
  } = useLandingPages();

  const { allProducts: contextProducts, getEffectiveProduct, refreshProducts } = useInventory();
  const [dbProducts, setDbProducts] = useState<Product[] | null>(null);

  const fetchDbProducts = useCallback(async () => {
    try {
      const serverProducts = await getAllProducts(true);
      if (serverProducts) {
        setDbProducts(serverProducts.map(fromDbProduct));
      }
    } catch (e) {
      console.warn('[AdminLandingPages] Failed to load DB products:', e);
    }
  }, []);

  useEffect(() => {
    fetchDbProducts();
    refreshProducts();
  }, [fetchDbProducts, refreshProducts]);

  // Merge DB products, context products, and static fallback
  const activeProducts = useMemo(() => {
    const base = dbProducts !== null ? dbProducts : contextProducts.length > 0 ? contextProducts : PRODUCTS;
    const map = new Map<string, Product>();
    base.forEach((p) => {
      map.set(p.id, p);
      map.set(p.slug, p);
    });

    const merged = [...base];
    contextProducts.forEach((cp) => {
      if (!map.has(cp.id) && !map.has(cp.slug)) {
        merged.unshift(cp);
      }
    });

    return merged.map(getEffectiveProduct);
  }, [dbProducts, contextProducts, getEffectiveProduct]);

  /* ─── Local UI state ─────────────────── */
  const [showModal, setShowModal] = useState(false);
  const [editingPage, setEditingPage] = useState<LandingPage | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  /* ─── Form state ─────────────────────── */
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [headline, setHeadline] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState<SortOrder>('manual');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');

  /* ─── Filtered pages ─────────────────── */
  const filteredPages = useMemo(() => {
    if (!searchQuery.trim()) return pages;
    const q = searchQuery.toLowerCase();
    return pages.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.headline.toLowerCase().includes(q)
    );
  }, [pages, searchQuery]);

  /* ─── Filtered products for picker ───── */
  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return activeProducts;
    const q = productSearch.toLowerCase();
    return activeProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
    );
  }, [activeProducts, productSearch]);

  /* ─── Helpers ────────────────────────── */
  const resetForm = () => {
    setTitle('');
    setSlug('');
    setSlugManuallyEdited(false);
    setHeadline('');
    setSubtitle('');
    setSelectedProductIds([]);
    setSortOrder('manual');
    setIsActive(true);
    setFormError(null);
    setProductSearch('');
    setEditingPage(null);
  };

  const openCreateModal = () => {
    fetchDbProducts();
    refreshProducts();
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (page: LandingPage) => {
    fetchDbProducts();
    refreshProducts();
    setEditingPage(page);
    setTitle(page.title);
    setSlug(page.slug);
    setSlugManuallyEdited(true);
    setHeadline(page.headline);
    setSubtitle(page.subtitle || '');
    setSelectedProductIds([...page.productIds]);
    setSortOrder(page.sortOrder || 'manual');
    setIsActive(page.isActive);
    setFormError(null);
    setProductSearch('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    resetForm();
  };

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleCopyUrl = (pageSlug: string) => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    navigator.clipboard.writeText(`${baseUrl}/collections/${pageSlug}`);
    setCopiedSlug(pageSlug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugManuallyEdited) {
      setSlug(slugify(value));
    }
  };

  const toggleProduct = (productId: string) => {
    setSelectedProductIds((prev) => {
      const prod = activeProducts.find((p) => p.id === productId || p.slug === productId);
      const isCurrentlySelected = prev.some((id) => id === productId || (prod && (id === prod.slug || id === prod.id)));
      if (isCurrentlySelected) {
        return prev.filter((id) => id !== productId && (!prod || (id !== prod.slug && id !== prod.id)));
      } else {
        return [...prev, productId];
      }
    });
  };

  /* ─── Form submission ────────────────── */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!title.trim()) {
      setFormError('Page title is required.');
      return;
    }
    if (!cleanSlug) {
      setFormError('URL slug is required.');
      return;
    }
    if (!headline.trim()) {
      setFormError('Page headline is required.');
      return;
    }
    if (selectedProductIds.length === 0) {
      setFormError('Select at least one product.');
      return;
    }
    if (!isSlugAvailable(cleanSlug, editingPage?.id)) {
      setFormError(`Slug "${cleanSlug}" is already in use.`);
      return;
    }

    if (editingPage) {
      updatePage(editingPage.id, {
        title: title.trim(),
        slug: cleanSlug,
        headline: headline.trim(),
        subtitle: subtitle.trim() || undefined,
        productIds: selectedProductIds,
        sortOrder,
        isActive,
      });
      showSuccess(`"${title.trim()}" updated successfully.`);
    } else {
      const input: LandingPageCreateInput = {
        title: title.trim(),
        slug: cleanSlug,
        headline: headline.trim(),
        subtitle: subtitle.trim() || undefined,
        productIds: selectedProductIds,
        sortOrder,
        isActive,
      };
      createPage(input);
      showSuccess(`"${title.trim()}" created! URL: /collections/${cleanSlug}`);
    }

    closeModal();
  };

  const handleDelete = (id: string) => {
    const page = pages.find((p) => p.id === id);
    deletePage(id);
    setDeleteConfirmId(null);
    showSuccess(`"${page?.title}" deleted.`);
  };

  /* ─── Stats ──────────────────────────── */
  const activeCount = pages.filter((p) => p.isActive).length;
  const totalProducts = new Set(pages.flatMap((p) => p.productIds)).size;

  return (
    <div className="space-y-6">
      {/* Success toast */}
      {successMessage && (
        <div className="fixed top-20 right-6 z-50 flex items-center space-x-2 px-4 py-3 bg-emerald-950/90 border border-emerald-600/40 text-emerald-300 rounded-sm shadow-xl backdrop-blur-sm text-sm animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gold tracking-tight flex items-center space-x-2">
            <FileText className="w-6 h-6" />
            <span>Landing Pages</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Create unlisted collection pages for Facebook ads &amp; external campaigns
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center space-x-2 px-4 py-2.5 bg-gold text-ink font-bold rounded-xs hover:bg-gold-light transition-colors shadow-sm text-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Create Landing Page</span>
        </button>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-[#141414] border border-white/10 rounded-sm px-4 py-3">
          <div className="text-3xl font-extrabold tabular-nums tracking-tight text-white">{pages.length}</div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold mt-1">Total Pages</div>
        </div>
        <div className="bg-[#141414] border border-white/10 rounded-sm px-4 py-3">
          <div className="text-3xl font-extrabold tabular-nums tracking-tight text-emerald-400">{activeCount}</div>
          <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold mt-1">Active</div>
        </div>
        <div className="bg-[#141414] border border-white/10 rounded-sm px-4 py-3">
          <div className="text-3xl font-extrabold tabular-nums tracking-tight text-blue-400">{totalProducts}</div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold mt-1">Products Featured</div>
        </div>
      </div>

      {/* Search */}
      {pages.length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-paper/40" />
          <input
            type="text"
            placeholder="Search pages by title, slug, or headline..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-[#141414] border border-white/10 rounded-sm text-sm text-paper placeholder:text-paper/30 focus:outline-none focus:border-gold/40 transition-colors"
          />
        </div>
      )}

      {/* Pages List */}
      {filteredPages.length === 0 ? (
        <div className="text-center py-16 bg-[#141414] border border-white/10 rounded-sm">
          <FileText className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
          <h3 className="text-base font-bold text-white mb-1">
            {pages.length === 0 ? 'No landing pages yet' : 'No results found'}
          </h3>
          <p className="text-xs text-zinc-400 mb-6">
            {pages.length === 0
              ? 'Create your first collection page for Facebook ad campaigns.'
              : 'Try a different search term.'}
          </p>
          {pages.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-gold/15 text-gold border border-gold/30 rounded-xs hover:bg-gold/25 transition-colors text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Create Your First Page</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPages.map((page) => {
            const pageProducts = activeProducts.filter((p) =>
              page.productIds.includes(p.id) || page.productIds.includes(p.slug)
            );
            return (
              <div
                key={page.id}
                className={`bg-[#141414] border rounded-sm overflow-hidden transition-colors ${
                  page.isActive
                    ? 'border-white/10 hover:border-gold/30'
                    : 'border-white/5 opacity-60 hover:opacity-80'
                }`}
              >
                <div className="p-4 sm:p-5">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2 mb-1">
                        <h3 className="text-base sm:text-lg text-white font-bold tracking-tight truncate">
                          {page.title}
                        </h3>
                        <span
                          className={`shrink-0 text-[9px] uppercase px-1.5 py-0.5 rounded-xs font-bold border ${
                            page.isActive
                              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-600/30'
                              : 'bg-red-950/40 text-red-400 border-red-600/30'
                          }`}
                        >
                          {page.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-paper/40">
                        <Link2 className="w-3 h-3" />
                        <span className="font-mono">/collections/{page.slug}</span>
                        <span className="text-paper/20">·</span>
                        <span>{pageProducts.length} product{pageProducts.length !== 1 ? 's' : ''}</span>
                        <span className="text-paper/20">·</span>
                        <span>
                          {new Date(page.createdAt).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        <span className="text-paper/20">·</span>
                        <span className="inline-flex items-center space-x-1">
                          <ArrowUpDown className="w-2.5 h-2.5" />
                          <span>
                            {(page.sortOrder || 'manual') === 'manual'
                              ? 'Manual'
                              : page.sortOrder === 'most-purchased'
                              ? 'Most Purchased'
                              : page.sortOrder === 'newest'
                              ? 'Newest First'
                              : page.sortOrder === 'oldest'
                              ? 'Oldest First'
                              : 'Best Rating'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center space-x-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(page.slug)}
                        className="p-2 bg-[#1C1C1C] hover:bg-[#252525] border border-white/10 rounded-xs text-paper/60 hover:text-gold transition-colors"
                        title="Copy URL"
                      >
                        {copiedSlug === page.slug ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <a
                        href={`/collections/${page.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 bg-[#1C1C1C] hover:bg-[#252525] border border-white/10 rounded-xs text-paper/60 hover:text-gold transition-colors"
                        title="Preview page"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEditModal(page)}
                        className="p-2 bg-[#1C1C1C] hover:bg-[#252525] border border-white/10 rounded-xs text-paper/60 hover:text-gold transition-colors"
                        title="Edit page"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePageStatus(page.id)}
                        className={`p-2 border rounded-xs transition-colors ${
                          page.isActive
                            ? 'bg-[#1C1C1C] hover:bg-red-950/40 border-white/10 hover:border-red-600/30 text-paper/60 hover:text-red-400'
                            : 'bg-[#1C1C1C] hover:bg-emerald-950/40 border-white/10 hover:border-emerald-600/30 text-paper/60 hover:text-emerald-400'
                        }`}
                        title={page.isActive ? 'Deactivate' : 'Activate'}
                      >
                        {page.isActive ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {deleteConfirmId === page.id ? (
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(page.id)}
                            className="px-2 py-1.5 bg-red-950/60 border border-red-600/40 rounded-xs text-red-300 text-[10px] font-bold uppercase hover:bg-red-900/60 transition-colors"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(null)}
                            className="p-1.5 text-paper/40 hover:text-paper/70"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(page.id)}
                          className="p-2 bg-[#1C1C1C] hover:bg-red-950/40 border border-white/10 hover:border-red-600/30 rounded-xs text-paper/60 hover:text-red-400 transition-colors"
                          title="Delete page"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Headline preview */}
                  <div className="mt-3 px-3 py-2 bg-[#0E0E0E] border border-white/5 rounded-xs">
                    <p className="text-sm text-zinc-300 font-medium italic">&ldquo;{page.headline}&rdquo;</p>
                    {page.subtitle && (
                      <p className="text-xs text-zinc-400 mt-0.5">{page.subtitle}</p>
                    )}
                  </div>

                  {/* Product thumbnails */}
                  {pageProducts.length > 0 && (
                    <div className="mt-3 flex items-center space-x-2 overflow-x-auto scrollbar-none">
                      {pageProducts.slice(0, 6).map((product) => (
                        <div
                          key={product.id}
                          className="shrink-0 w-10 h-10 rounded-xs overflow-hidden border border-white/10 bg-[#0E0E0E]"
                          title={product.name}
                        >
                          <Image
                            src={product.featuredImage}
                            alt={product.name}
                            width={40}
                            height={40}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                      {pageProducts.length > 6 && (
                        <div className="shrink-0 w-10 h-10 rounded-xs border border-white/10 bg-[#1C1C1C] flex items-center justify-center text-[10px] text-zinc-400 font-bold">
                          +{pageProducts.length - 6}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Create / Edit Modal ─────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#141414] border border-gold/20 rounded-sm w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            {/* Modal Header */}
            <div className="sticky top-0 bg-[#141414] border-b border-white/10 px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  {editingPage ? 'Edit Landing Page' : 'Create Landing Page'}
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5 font-medium">
                  {editingPage
                    ? 'Update page settings and products'
                    : 'Build an unlisted collection page for external campaigns'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 text-paper/50 hover:text-paper hover:bg-[#222] rounded-xs transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {formError && (
                <div className="flex items-center space-x-2 px-3 py-2.5 bg-red-950/40 border border-red-600/30 rounded-xs text-red-300 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Title */}
              <div>
                <label className="block text-xs font-semibold text-paper/70 uppercase tracking-wider mb-1.5">
                  Page Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. Summer Sale — Jewelry Sets"
                  className="w-full px-3 py-2.5 bg-[#0E0E0E] border border-white/10 rounded-xs text-sm text-paper placeholder:text-paper/25 focus:outline-none focus:border-gold/40 transition-colors"
                />
                <p className="text-[10px] text-paper/30 mt-1">Internal name. Not shown to visitors.</p>
              </div>

              {/* Slug */}
              <div>
                <label className="block text-xs font-semibold text-paper/70 uppercase tracking-wider mb-1.5">
                  URL Slug <span className="text-red-400">*</span>
                </label>
                <div className="flex items-center">
                  <span className="px-3 py-2.5 bg-[#0A0A0A] border border-white/10 border-r-0 rounded-l-xs text-xs text-paper/40 font-mono shrink-0">
                    /collections/
                  </span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                    }}
                    placeholder="summer-sale-jewelry"
                    className="flex-1 px-3 py-2.5 bg-[#0E0E0E] border border-white/10 rounded-r-xs text-sm text-paper font-mono placeholder:text-paper/25 focus:outline-none focus:border-gold/40 transition-colors"
                  />
                </div>
                {slug && !isSlugAvailable(slug, editingPage?.id) && (
                  <p className="text-[10px] text-red-400 mt-1">This slug is already taken.</p>
                )}
              </div>

              {/* Headline */}
              <div>
                <label className="block text-xs font-semibold text-paper/70 uppercase tracking-wider mb-1.5">
                  Page Headline <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Exclusive Summer Collection"
                  className="w-full px-3 py-2.5 bg-[#0E0E0E] border border-white/10 rounded-xs text-sm text-paper placeholder:text-paper/25 focus:outline-none focus:border-gold/40 transition-colors"
                />
                <p className="text-[10px] text-paper/30 mt-1">Main heading shown to visitors at the top of the page.</p>
              </div>

              {/* Subtitle */}
              <div>
                <label className="block text-xs font-semibold text-paper/70 uppercase tracking-wider mb-1.5">
                  Subtitle <span className="text-paper/30">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Up to 30% off on selected pieces"
                  className="w-full px-3 py-2.5 bg-[#0E0E0E] border border-white/10 rounded-xs text-sm text-paper placeholder:text-paper/25 focus:outline-none focus:border-gold/40 transition-colors"
                />
              </div>

              {/* Sort Order */}
              <div>
                <label className="block text-xs font-semibold text-paper/70 uppercase tracking-wider mb-1.5">
                  <span className="flex items-center space-x-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Product Sort Order</span>
                  </span>
                </label>
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  className="w-full px-3 py-2.5 bg-[#0E0E0E] border border-white/10 rounded-xs text-sm text-paper focus:outline-none focus:border-gold/40 transition-colors appearance-none cursor-pointer"
                  style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center' }}
                >
                  <option value="manual">Manual — Use drag order above</option>
                  <option value="most-purchased">Auto — Most Purchased First</option>
                  <option value="newest">Auto — Newest to Oldest</option>
                  <option value="oldest">Auto — Oldest to Newest</option>
                  <option value="best-rating">Auto — Best Seller by Rating</option>
                </select>
                <p className="text-[10px] text-paper/30 mt-1">
                  {sortOrder === 'manual'
                    ? 'Products appear in the order you selected them.'
                    : sortOrder === 'most-purchased'
                    ? 'Products are sorted by total purchase count (highest first).'
                    : sortOrder === 'newest'
                    ? 'Products are sorted by creation date (newest first).'
                    : sortOrder === 'oldest'
                    ? 'Products are sorted by creation date (oldest first).'
                    : 'Products are sorted by average customer rating (highest first).'}
                </p>
              </div>

              {/* Status Toggle */}
              <div className="flex items-center justify-between px-3 py-2.5 bg-[#0E0E0E] border border-white/10 rounded-xs">
                <div>
                  <span className="text-xs font-semibold text-paper/70 uppercase tracking-wider">Page Status</span>
                  <p className="text-[10px] text-paper/30 mt-0.5">
                    {isActive ? 'Page is live and accessible via URL' : 'Page returns 404 when visited'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsActive(!isActive)}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    isActive ? 'bg-emerald-600' : 'bg-[#333]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform shadow-sm ${
                      isActive ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Product Picker */}
              <div>
                <label className="block text-xs font-semibold text-paper/70 uppercase tracking-wider mb-1.5">
                  Select Products <span className="text-red-400">*</span>
                  <span className="text-paper/30 normal-case font-normal ml-2">
                    ({selectedProductIds.length} selected)
                  </span>
                </label>

                {/* Product search */}
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-paper/30" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products..."
                    className="w-full pl-9 pr-4 py-2 bg-[#0E0E0E] border border-white/10 rounded-xs text-xs text-paper placeholder:text-paper/25 focus:outline-none focus:border-gold/40 transition-colors"
                  />
                </div>

                {/* Product grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1 scrollbar-thin">
                  {filteredProducts.map((product) => {
                    const isSelected = selectedProductIds.includes(product.id) || selectedProductIds.includes(product.slug);
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => toggleProduct(product.id)}
                        className={`flex items-center space-x-3 p-2.5 rounded-xs border transition-all text-left ${
                          isSelected
                            ? 'bg-gold/10 border-gold/40 ring-1 ring-gold/20'
                            : 'bg-[#0E0E0E] border-white/8 hover:border-white/20'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xs overflow-hidden shrink-0 bg-[#1A1A1A]">
                          <Image
                            src={product.featuredImage}
                            alt={product.name}
                            width={40}
                            height={40}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs font-medium truncate ${isSelected ? 'text-gold' : 'text-paper/80'}`}>
                            {product.name}
                          </p>
                          <p className="text-[10px] text-paper/40">
                            {product.categoryLabel} · ৳{formatPrice(product.price)}
                          </p>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-xs border-2 flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-gold border-gold text-ink'
                              : 'border-white/20 bg-transparent'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected chips */}
                {selectedProductIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {selectedProductIds.map((id) => {
                      const product = activeProducts.find((p) => p.id === id || p.slug === id);
                      if (!product) return null;
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center space-x-1 px-2 py-1 bg-gold/10 border border-gold/25 rounded-xs text-[10px] text-gold font-medium"
                        >
                          <span className="truncate max-w-[120px]">{product.name}</span>
                          <button
                            type="button"
                            onClick={() => toggleProduct(id)}
                            className="hover:text-red-400 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Submit */}
              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-sm text-paper/60 hover:text-paper border border-white/10 hover:border-white/20 rounded-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center space-x-2 px-5 py-2 bg-gold text-ink font-semibold rounded-xs hover:bg-gold-light transition-colors shadow-sm text-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{editingPage ? 'Save Changes' : 'Create Page'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
