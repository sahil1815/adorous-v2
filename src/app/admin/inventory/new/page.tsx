'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useInventory } from '@/context/InventoryContext';
import { ProductCategory, Product, Colorway, BangleSetTier } from '@/types';
import { createProductAction, getProductById } from '@/app/actions/productActions';
import CraftSpecificationsEditor from '@/components/admin/CraftSpecificationsEditor';
import BangleSizingEditor, { DEFAULT_BANGLE_SIZES } from '@/components/admin/BangleSizingEditor';
import BangleSetPricingEditor, { DEFAULT_CHURI_SET_TIERS } from '@/components/admin/BangleSetPricingEditor';
import ProductTrustPolicyEditor from '@/components/admin/ProductTrustPolicyEditor';
import ProductCustomInstructionsEditor from '@/components/admin/ProductCustomInstructionsEditor';
import ProductPricingEditor from '@/components/admin/inventory/ProductPricingEditor';
import {
  parseCustomNoteConfig,
  serializeCustomNoteConfig,
} from '@/lib/customInstructions';
import { calculateSellingPrice } from '@/lib/pricing';
import { getProductPieceInfo } from '@/lib/productPieces';
import {
  ArrowLeft,
  Sparkles,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  ShieldAlert,
  Tag,
  Check,
  Eye,
  EyeOff,
  Copy,
  Loader2,
  Star,
  Layers,
  Palette,
  X,
} from 'lucide-react';

const CATEGORY_OPTIONS: { slug: ProductCategory; label: string }[] = [
  { slug: 'jewelry', label: 'Fashion Jewelry Sets' },
  { slug: 'bags', label: "Ladies' Handbags" },
  { slug: 'churi', label: 'Bangles & Churi' },
  { slug: 'earrings', label: 'Chandbalis & Jhumkas' },
  { slug: 'more', label: 'More' },
];

// Verified 100% Still-Life Photography Presets (Strictly No Humans)
const STILL_LIFE_PRESETS = [
  {
    name: 'Warm Stone Bridal Plinth',
    category: 'jewelry',
    url: '/images/products/zari-bridal-choker-set/featured.png',
  },
  {
    name: 'Velvet Keepsake Hasli Tray',
    category: 'jewelry',
    url: '/images/products/noor-filigree-hasli-set/featured.png',
  },
  {
    name: 'Polki Pendant Stone Pedestal',
    category: 'jewelry',
    url: '/images/products/roshni-polki-pendant-set/featured.png',
  },
  {
    name: 'Plush Velvet Churi Stack',
    category: 'churi',
    url: '/images/products/velvet-mehendi-churi-stack/featured.png',
  },
  {
    name: 'Carved Antique Karas on Stone',
    category: 'churi',
    url: '/images/products/zamindar-antique-gold-kara/featured.png',
  },
  {
    name: 'Emerald Polki Bangles Stand',
    category: 'churi',
    url: '/images/products/emerald-twilight-polki-churi/featured.png',
  },
  {
    name: 'Architectural Top-Handle Bag',
    category: 'bags',
    url: '/images/products/jamdani-weave-leather-tote/featured.png',
  },
  {
    name: 'Gold Clasp Evening Box Bag',
    category: 'bags',
    url: '/images/products/zamindar-gold-clasp-clutch/featured.png',
  },
  {
    name: 'Bell Jhumkas on Marble Stand',
    category: 'earrings',
    url: '/images/products/gulshan-bell-jhumka/featured.png',
  },
  {
    name: 'Royal Navratan Chandbalis',
    category: 'earrings',
    url: '/images/products/navratan-regal-chandbali/featured.png',
  },
  {
    name: 'Monsoon Chestnut Wood Umbrella',
    category: 'more',
    url: '/images/products/monsoon-luxe-wood-umbrella/featured.png',
  },
];

export default function AddProductPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-paper/40">
          <Loader2 className="w-6 h-6 animate-spin text-gold" />
        </div>
      }
    >
      <AddProductContent />
    </Suspense>
  );
}

function AddProductContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const duplicateId = searchParams.get('duplicate') || searchParams.get('copyFrom');
  const { addProduct } = useInventory();

  // Basic Details
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [isSlugCustomized, setIsSlugCustomized] = useState(false);
  const [category, setCategory] = useState<ProductCategory>('jewelry');
  const [tagline, setTagline] = useState('');
  const [basePrice, setBasePrice] = useState<number | string>(3850);
  const [discount, setDiscount] = useState<number | string>('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [discountEnabled, setDiscountEnabled] = useState<boolean>(true);
  const [description, setDescription] = useState('');

  // Visibility & Duplication
  const [isHidden, setIsHidden] = useState(false);
  const [duplicatedFrom, setDuplicatedFrom] = useState<{ id: string; name: string } | null>(null);
  const [isLoadingDuplicate, setIsLoadingDuplicate] = useState(false);

  // Load product to duplicate if duplicateId is provided in URL
  useEffect(() => {
    if (!duplicateId) return;
    let isMounted = true;
    async function loadDuplicate() {
      try {
        setIsLoadingDuplicate(true);
        const prod = await getProductById(duplicateId as string);
        if (!prod || !isMounted) return;

        setName(`${prod.name} (Copy)`);
        const baseSlug = prod.slug.replace(/-copy(-\d+)?$/, '');
        const randomSuffix = Math.floor(100 + Math.random() * 900);
        setSlug(`${baseSlug}-copy-${randomSuffix}`);
        setIsSlugCustomized(true);
        setCategory(prod.category as ProductCategory);
        setTagline(prod.tagline || '');
        const effectiveBase = prod.originalPrice && prod.originalPrice > prod.price
          ? prod.originalPrice
          : prod.price;
        setBasePrice(effectiveBase);
        if (prod.discount !== null && prod.discount !== undefined) {
          setDiscount(prod.discount);
          setDiscountType((prod.discountType as any) === 'flat' ? 'flat' : 'percent');
          setDiscountEnabled((prod as any).discountEnabled !== false);
        } else if (prod.originalPrice && prod.originalPrice > prod.price) {
          const existingPct = Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100);
          setDiscount(existingPct);
          setDiscountType('percent');
          setDiscountEnabled(true);
        } else {
          setDiscount('');
          setDiscountType('percent');
          setDiscountEnabled((prod as any).discountEnabled !== false);
        }
        setDescription(prod.description || '');

        const featImg = prod.featuredImage || STILL_LIFE_PRESETS[0].url;
        setFeaturedImage(featImg);
        const gImages =
          prod.galleryImages && prod.galleryImages.length > 0
            ? prod.galleryImages.map((g: any) => (typeof g === 'string' ? g : g.url))
            : [featImg];
        setGalleryImages(gImages);
        setActivePreviewImage(featImg);

        setDetails(
          Array.isArray(prod.details)
            ? prod.details.map((d: any) => (typeof d === 'string' ? d : d.text))
            : []
        );
        setPiecesIncluded(
          Array.isArray(prod.piecesIncluded)
            ? prod.piecesIncluded.map((p: any) => (typeof p === 'string' ? p : p.text))
            : []
        );
        setHasComplimentaryItem(Boolean(prod.complimentaryItem));
        setComplimentaryItemText(prod.complimentaryItem || 'Adorous Signature Keepsake Box & Velvet Pouch');

        setColorways(
          (prod.colorways || []).map((cw: any, idx: number) => ({
            id: `cw-copy-${Date.now()}-${idx}`,
            name: cw.name,
            hex: cw.hex,
            inStock: true, // Duplicated piece starts with active in-stock variant
            image: cw.image || null,
          }))
        );

        setIncludeSizes(Boolean((prod as any).sizes && (prod as any).sizes.length > 0));
        if (Array.isArray((prod as any).sizes) && (prod as any).sizes.length > 0) {
          setCustomSizes((prod as any).sizes);
        }
        setAllowMultipleColors((prod as any).allowMultipleColors !== undefined ? Boolean((prod as any).allowMultipleColors) : true);
        setAllowMultipleSizes(Boolean((prod as any).allowMultipleSizes));
        const parsedCustomNote = parseCustomNoteConfig(prod as any);
        setHasCustomNote(parsedCustomNote.enabled);
        setCustomNoteTitle(parsedCustomNote.customTitle);
        setCustomNotePrompt(parsedCustomNote.customPrompt);
        setHasSetPricing(Boolean((prod as any).hasSetPricing));
        if ((prod as any).setPricingBanner) {
          setSetPricingBanner((prod as any).setPricingBanner);
        }
        if (Array.isArray((prod as any).setTiers) && (prod as any).setTiers.length > 0) {
          setSetTiers((prod as any).setTiers);
        }
        setShowSetPriceInButtons(Boolean((prod as any).showSetPriceInButtons));
        setActualPricePosition((prod as any).actualPricePosition || 'top');
        setUnitPriceHeaderPrompt((prod as any).unitPriceHeaderPrompt || '');
        setHasCustomTrustPolicy(Boolean((prod as any).hasCustomTrustPolicy));
        setTrustGuaranteeTitle((prod as any).trustGuaranteeTitle || '');
        setTrustGuaranteeText((prod as any).trustGuaranteeText || '');
        setTrustExchangeTitle((prod as any).trustExchangeTitle || '৭ দিনের এক্সচেঞ্জ :');
        setTrustExchangeText((prod as any).trustExchangeText || 'সাইজ ও ফিনিশ পরিবর্তনযোগ্য');
        setTrustDeliveryTitle((prod as any).trustDeliveryTitle || 'ডেলিভারি :');
        setTrustDeliveryText((prod as any).trustDeliveryText || 'Dhaka 1–2 days (৳80) · Outside Dhaka 2–4 days (৳130)');
        setShowTrustGuarantee((prod as any).showTrustGuarantee !== false);
        setShowTrustExchange((prod as any).showTrustExchange !== false);
        setShowTrustDelivery((prod as any).showTrustDelivery !== false);
        setIsNewDrop(true);
        setIsBestseller(false);
        setIsGiftPick(Boolean(prod.isGiftPick));
        setIsHidden(Boolean(prod.isHidden));
        setDuplicatedFrom({ id: prod.id, name: prod.name });
      } catch (err) {
        console.error('Failed to load duplicate product:', err);
      } finally {
        if (isMounted) setIsLoadingDuplicate(false);
      }
    }
    loadDuplicate();
    return () => {
      isMounted = false;
    };
  }, [duplicateId]);

  // Image Showcase & Gallery Selection
  const [imageMode, setImageMode] = useState<'preset' | 'upload' | 'url'>('preset');
  const [featuredImage, setFeaturedImage] = useState<string>(STILL_LIFE_PRESETS[0].url);
  const [galleryImages, setGalleryImages] = useState<string[]>([STILL_LIFE_PRESETS[0].url]);
  const [activePreviewImage, setActivePreviewImage] = useState<string>(STILL_LIFE_PRESETS[0].url);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  // Bullet Points
  const [details, setDetails] = useState<string[]>([
    'Gold-tone anti-tarnish alloy finish',
    'Hypoallergenic, skin-friendly craftsmanship',
    'Lightweight comfort for festive and everyday wear',
    'Quality-checked before dispatch from our Rajshahi boutique',
  ]);

  // Pieces Included
  const [piecesIncluded, setPiecesIncluded] = useState<string[]>([
    '1x Choker Necklace',
    '1x Pair of Matching Chandbalis',
    '1x Velvet Keepsake Pouch',
  ]);
  const [newPieceText, setNewPieceText] = useState('');

  // Complimentary Packaging / Gift Item
  const [hasComplimentaryItem, setHasComplimentaryItem] = useState(false);
  const [complimentaryItemText, setComplimentaryItemText] = useState('Adorous Signature Keepsake Box & Velvet Pouch');

  // Colorways
  const [colorways, setColorways] = useState<Colorway[]>([
    { id: 'antique-gold', name: 'Antique Gold', hex: '#D4AF37', inStock: true, image: STILL_LIFE_PRESETS[0].url },
    { id: 'emerald-green', name: 'Emerald Velvet', hex: '#1B4D3E', inStock: true },
  ]);
  const [colorName, setColorName] = useState('');
  const [colorHex, setColorHex] = useState('#B3804A');
  const [selectedColorImage, setSelectedColorImage] = useState<string>('');

  // Sizing & Badges
  const [includeSizes, setIncludeSizes] = useState(true);
  const [customSizes, setCustomSizes] = useState<string[]>(DEFAULT_BANGLE_SIZES);
  const [allowMultipleColors, setAllowMultipleColors] = useState(true);
  const [allowMultipleSizes, setAllowMultipleSizes] = useState(false);
  const [hasCustomNote, setHasCustomNote] = useState(false);
  const [customNoteTitle, setCustomNoteTitle] = useState('');
  const [customNotePrompt, setCustomNotePrompt] = useState('');

  // Set / Tiered Pricing
  const [hasSetPricing, setHasSetPricing] = useState(false);
  const [setPricingBanner, setSetPricingBanner] = useState('২৪ সেটের ক্ষেত্রে প্রতি সেটের প্রাইস ৯০ টাকা (সাশ্রয়ী অফার)');
  const [setTiers, setSetTiers] = useState<BangleSetTier[]>(DEFAULT_CHURI_SET_TIERS);
  const [showSetPriceInButtons, setShowSetPriceInButtons] = useState(false);
  const [actualPricePosition, setActualPricePosition] = useState<'top' | 'after_set' | 'after_color' | 'after_quantity'>('top');
  const [unitPriceHeaderPrompt, setUnitPriceHeaderPrompt] = useState('প্রতি সেট মাত্র');

  // Trust & Guarantee policy
  const [hasCustomTrustPolicy, setHasCustomTrustPolicy] = useState(false);
  const [trustGuaranteeTitle, setTrustGuaranteeTitle] = useState('');
  const [trustGuaranteeText, setTrustGuaranteeText] = useState('');
  const [trustExchangeTitle, setTrustExchangeTitle] = useState('৭ দিনের এক্সচেঞ্জ :');
  const [trustExchangeText, setTrustExchangeText] = useState('সাইজ ও ফিনিশ পরিবর্তনযোগ্য');
  const [trustDeliveryTitle, setTrustDeliveryTitle] = useState('ডেলিভারি :');
  const [trustDeliveryText, setTrustDeliveryText] = useState('Dhaka 1–2 days (৳80) · Outside Dhaka 2–4 days (৳130)');
  const [showTrustGuarantee, setShowTrustGuarantee] = useState(true);
  const [showTrustExchange, setShowTrustExchange] = useState(true);
  const [showTrustDelivery, setShowTrustDelivery] = useState(true);

  const [isNewDrop, setIsNewDrop] = useState(true);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isGiftPick, setIsGiftPick] = useState(false);

  // States
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Generate slug automatically from title unless user edited it
  const handleNameChange = (val: string) => {
    setName(val);
    if (!isSlugCustomized) {
      const generated = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      setSlug(generated);
    }
  };

  // Handle Multi-file or Single-file Image Upload (Uploads to Cloudflare R2; falls back locally if unconfigured)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const validFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(f.name)) {
        validFiles.push(f);
      }
    }
    e.target.value = '';

    if (validFiles.length === 0) {
      setErrorMsg('Please select valid image files (JPG, PNG, WEBP, or HEIC).');
      return;
    }

    setIsUploadingImages(true);
    setUploadNotice(null);
    setErrorMsg(null);

    const readAsDataUrl = (file: File) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.readAsDataURL(file);
      });

    try {
      const uploadedUrls: string[] = [];
      let usedLocalFallback = false;

      for (const file of validFiles) {
        if (usedLocalFallback) {
          uploadedUrls.push(await readAsDataUrl(file));
          continue;
        }
        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', 'products');
        const res = await fetch('/api/admin/upload-image', { method: 'POST', body: formData });
        const data = await res.json().catch(() => ({}));

        if (res.status === 503 && data?.code === 'R2_NOT_CONFIGURED') {
          usedLocalFallback = true;
          uploadedUrls.push(await readAsDataUrl(file));
          continue;
        }

        if (!res.ok || !data?.success || !data?.url) {
          throw new Error(data?.error || `Failed to upload ${file.name}.`);
        }
        uploadedUrls.push(data.url);
      }

      if (uploadedUrls.length > 0) {
        setGalleryImages((prev) => [...prev, ...uploadedUrls]);
        setActivePreviewImage(uploadedUrls[0]);
        if (!featuredImage) {
          setFeaturedImage(uploadedUrls[0]);
        }
        setUploadNotice(
          usedLocalFallback
            ? 'Cloudflare R2 keys not set yet on this server — image attached locally. Add R2 env vars to upload directly to media.adorousfashion.store.'
            : `Uploaded ${uploadedUrls.length} photo(s) to Cloudflare R2`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image upload failed. Please try again.');
    } finally {
      setIsUploadingImages(false);
    }
  };

  const handleAddCustomUrl = () => {
    const trimmed = customImageUrl.trim();
    if (!trimmed) return;
    if (!galleryImages.includes(trimmed)) {
      setGalleryImages((prev) => [...prev, trimmed]);
    }
    setActivePreviewImage(trimmed);
    if (!featuredImage) {
      setFeaturedImage(trimmed);
    }
    setCustomImageUrl('');
    setErrorMsg(null);
  };

  const handleSelectPreset = (url: string) => {
    if (!galleryImages.includes(url)) {
      setGalleryImages((prev) => [...prev, url]);
    }
    setActivePreviewImage(url);
    if (!featuredImage) {
      setFeaturedImage(url);
    }
  };

  const handleSetFeatured = (url: string) => {
    setFeaturedImage(url);
    setActivePreviewImage(url);
  };

  const handleRemoveImage = (urlToRemove: string) => {
    if (galleryImages.length <= 1) {
      setErrorMsg('Product must have at least one image in the gallery.');
      return;
    }
    const updated = galleryImages.filter((img) => img !== urlToRemove);
    setGalleryImages(updated);
    if (featuredImage === urlToRemove) {
      setFeaturedImage(updated[0]);
    }
    if (activePreviewImage === urlToRemove) {
      setActivePreviewImage(updated[0]);
    }
    setColorways((prev) =>
      prev.map((cw) => (cw.image === urlToRemove ? { ...cw, image: undefined } : cw))
    );
  };

  // Add piece item
  const handleAddPiece = () => {
    if (!newPieceText.trim()) return;
    setPiecesIncluded([...piecesIncluded, newPieceText.trim()]);
    setNewPieceText('');
  };

  const handleRemovePiece = (index: number) => {
    setPiecesIncluded(piecesIncluded.filter((_, i) => i !== index));
  };

  // Add Colorway
  const handleAddColorway = () => {
    if (!colorName.trim()) return;
    const colorId = colorName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setColorways([
      ...colorways,
      {
        id: colorId,
        name: colorName.trim(),
        hex: colorHex,
        inStock: true,
        image: selectedColorImage ? selectedColorImage : undefined,
      },
    ]);
    setColorName('');
    setSelectedColorImage('');
  };

  const handleRemoveColorway = (index: number) => {
    if (colorways.length <= 1) {
      setErrorMsg('Product must have at least one colorway.');
      return;
    }
    setColorways(colorways.filter((_, i) => i !== index));
  };

  const handleColorwayImageChange = (index: number, imgUrl: string | undefined) => {
    setColorways((prev) =>
      prev.map((cw, i) => (i === index ? { ...cw, image: imgUrl || undefined } : cw))
    );
    if (imgUrl) {
      setActivePreviewImage(imgUrl);
    }
  };

  const handleSelectColorwayForPreview = (cw: Colorway) => {
    if (cw.image) {
      setActivePreviewImage(cw.image);
    } else {
      setActivePreviewImage(featuredImage);
    }
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg('Please enter a product title.');
      return;
    }

    if (!slug.trim()) {
      setErrorMsg('Please specify a URL slug.');
      return;
    }

    if (!featuredImage) {
      setErrorMsg('Please select or upload a featured still-life photo.');
      return;
    }

    if (Number(basePrice) <= 0) {
      setErrorMsg('Price must be greater than 0.');
      return;
    }

    const selectedCategoryOption = CATEGORY_OPTIONS.find((c) => c.slug === category);
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    if (!cleanSlug) {
      setErrorMsg('Please provide a valid URL slug using letters and numbers.');
      return;
    }

    setIsPublishing(true);

    const numBasePrice = Number(basePrice);
    const numDiscount = discount !== '' && !isNaN(Number(discount)) ? Number(discount) : 0;
    const finalPricing = calculateSellingPrice(numBasePrice, numDiscount, discountType, discountEnabled);

    const serializedCustomNotePrompt = serializeCustomNoteConfig({
      title: customNoteTitle,
      prompt: customNotePrompt,
      category,
    });

    const newProduct: Product = {
      id: `prod-${cleanSlug}-${Date.now()}`,
      slug: cleanSlug,
      name: name.trim(),
      category,
      categoryLabel: selectedCategoryOption ? selectedCategoryOption.label : 'Luxury Accessories',
      tagline: tagline.trim() || `${name.trim()} - Boutique Premium Luxury`,
      price: finalPricing.sellingPrice,
      originalPrice: finalPricing.discountAmount > 0 ? finalPricing.comparePrice : undefined,
      discount: numDiscount > 0 ? numDiscount : null,
      discountType: numDiscount > 0 ? discountType : null,
      discountEnabled,
      description: description.trim() || 'A premium curated piece designed for timeless elegance and luxury styling across Bangladesh.',
      details,
      piecesIncluded: piecesIncluded.length > 0 ? piecesIncluded : undefined,
      complimentaryItem: hasComplimentaryItem && complimentaryItemText.trim() ? complimentaryItemText.trim() : null,
      colorways,
      sizes: category === 'churi' && includeSizes ? customSizes : [],
      allowMultipleColors: category === 'churi' ? allowMultipleColors : true,
      allowMultipleSizes: category === 'churi' ? Boolean(includeSizes && allowMultipleSizes) : false,
      hasCustomNote,
      customNotePrompt: serializedCustomNotePrompt,
      hasSetPricing: category === 'churi' ? hasSetPricing : false,
      setPricingBanner: category === 'churi' && hasSetPricing ? setPricingBanner.trim() : null,
      setTiers: category === 'churi' && hasSetPricing ? setTiers : [],
      showSetPriceInButtons: category === 'churi' && hasSetPricing ? showSetPriceInButtons : false,
      actualPricePosition: category === 'churi' && hasSetPricing ? actualPricePosition : 'top',
      unitPriceHeaderPrompt: category === 'churi' && hasSetPricing ? unitPriceHeaderPrompt.trim() || null : null,
      hasCustomTrustPolicy,
      trustGuaranteeTitle: hasCustomTrustPolicy ? trustGuaranteeTitle.trim() || null : null,
      trustGuaranteeText: hasCustomTrustPolicy ? trustGuaranteeText.trim() || null : null,
      trustExchangeTitle: hasCustomTrustPolicy ? trustExchangeTitle.trim() || null : null,
      trustExchangeText: hasCustomTrustPolicy ? trustExchangeText.trim() || null : null,
      trustDeliveryTitle: hasCustomTrustPolicy ? trustDeliveryTitle.trim() || null : null,
      trustDeliveryText: hasCustomTrustPolicy ? trustDeliveryText.trim() || null : null,
      showTrustGuarantee: hasCustomTrustPolicy ? showTrustGuarantee : true,
      showTrustExchange: hasCustomTrustPolicy ? showTrustExchange : true,
      showTrustDelivery: hasCustomTrustPolicy ? showTrustDelivery : true,
      featuredImage,
      galleryImages: galleryImages.length > 0 ? galleryImages : [featuredImage],
      isNewDrop,
      isBestseller,
      isGiftPick,
      inStock: true,
      isHidden,
      featuredRank: 1,
      seoKeywords: [
        name.trim(),
        category,
        'premium jewelry',
        'Dhaka boutique',
        'cash on delivery Bangladesh',
      ],
      createdAt: new Date().toISOString(),
    };

    try {
      // 1. Persist directly to Neon PostgreSQL database via Server Action
      const res = await createProductAction(newProduct);
      if (!res.success) {
        setIsPublishing(false);
        setErrorMsg(res.error || 'Failed to save piece to database.');
        return;
      }

      // 2. Synchronize with local client context for instant reactivity
      addProduct((res as any).product || newProduct);

      setTimeout(() => {
        router.push('/admin/inventory');
      }, 500);
    } catch (err: any) {
      console.error('[handleSubmit] Error publishing piece:', err);
      setIsPublishing(false);
      setErrorMsg(err?.message || 'An error occurred while saving the product. Please try again.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center space-x-3">
          <Link
            href="/admin/inventory"
            className="p-2 bg-[#1C1C1C] hover:bg-[#252525] border border-white/10 text-paper/70 hover:text-paper rounded-xs transition-colors"
            title="Back to Inventory"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Add New Product
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Publish a new luxury design to the Adorous catalogue and live storefront.
            </p>
          </div>
        </div>
      </div>

      {/* Brand Mandate Banner */}
      <div className="p-4 bg-amber-950/30 border border-amber-600/40 rounded-xs flex items-start space-x-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-amber-200">
          <strong className="font-semibold block text-amber-300 uppercase tracking-wider text-[11px]">
            Strict Still-Life Mandate
          </strong>
          <p className="leading-relaxed text-paper/80">
            Adorous Fashion maintains an uncompromising visual identity: <strong>100% still-life product photography</strong> on warm stone plinths (<code className="text-gold font-mono">#DDD6CB</code>), velvet jewelry busts, or keepsakes trays. Strictly <strong>NO women models, faces, hands, or human silhouettes</strong> are permitted on any part of the platform.
          </p>
        </div>
      </div>

      {/* Duplication Notice Banner (if copying existing product) */}
      {isLoadingDuplicate && (
        <div className="p-4 bg-[#1A1A1A] border border-gold/40 rounded-xs flex items-center space-x-3 text-xs text-gold">
          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
          <span>Copying all details from source piece...</span>
        </div>
      )}

      {duplicatedFrom && !isLoadingDuplicate && (
        <div className="p-4 bg-[#1C1A14] border border-gold/40 rounded-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xs bg-gold/20 border border-gold/40 flex items-center justify-center shrink-0 text-gold">
              <Copy className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">
                Duplicating from <span className="text-gold font-bold italic">"{duplicatedFrom.name}"</span>
              </h4>
              <p className="text-xs text-paper/60 mt-0.5">
                All specifications, images, colorways, and descriptions have been copied. You can publish directly or customize any details below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setDuplicatedFrom(null);
              router.replace('/admin/inventory/new');
            }}
            className="text-xs text-paper/50 hover:text-paper underline shrink-0 px-2 py-1 transition-colors"
          >
            Start Empty
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-950/60 border border-red-700/40 rounded-xs flex items-center space-x-2 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Creation Form */}
      <form onSubmit={handleSubmit} className="space-y-8 text-xs">
        {/* Section: Product Visibility (Live vs Hidden) */}
        <div className="bg-[#141414] border border-white/10 p-5 sm:p-6 rounded-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              {isHidden ? (
                <EyeOff className="w-4 h-4 text-amber-400" />
              ) : (
                <Eye className="w-4 h-4 text-emerald-400" />
              )}
              <h2 className="text-base font-bold text-white tracking-tight">
                Frontend Visibility Status
              </h2>
            </div>
            <span
              className={`text-[10px] uppercase font-semibold px-2 py-0.5 rounded-xs border ${
                isHidden
                  ? 'bg-amber-950/60 text-amber-300 border-amber-800/40'
                  : 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40'
              }`}
            >
              {isHidden ? 'Hidden (Draft)' : 'Live & Discoverable'}
            </span>
          </div>

          <p className="text-xs text-paper/60 leading-relaxed">
            Choose whether this piece is immediately visible to visitors on the storefront or hidden for internal prep.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setIsHidden(false)}
              className={`p-3 rounded-xs border text-left transition-all cursor-pointer ${
                !isHidden
                  ? 'bg-emerald-950/30 border-emerald-500/60 text-paper shadow-sm'
                  : 'bg-[#1C1C1C] border-white/10 text-paper/50 hover:text-paper'
              }`}
            >
              <div className="flex items-center space-x-2 font-medium text-xs mb-1">
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span className={!isHidden ? 'text-emerald-300 font-semibold' : ''}>
                  Live on Storefront (Default)
                </span>
              </div>
              <p className="text-[11px] text-paper/50 leading-snug">
                Visible across homepage, category catalogs, search, and direct links.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setIsHidden(true)}
              className={`p-3 rounded-xs border text-left transition-all cursor-pointer ${
                isHidden
                  ? 'bg-amber-950/40 border-amber-500/60 text-paper shadow-sm'
                  : 'bg-[#1C1C1C] border-white/10 text-paper/50 hover:text-paper'
              }`}
            >
              <div className="flex items-center space-x-2 font-medium text-xs mb-1">
                <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                <span className={isHidden ? 'text-amber-300 font-semibold' : ''}>
                  Hidden from Frontend
                </span>
              </div>
              <p className="text-[11px] text-paper/50 leading-snug">
                Hidden from customers. Visible and editable only inside your admin inventory.
              </p>
            </button>
          </div>
        </div>

        {/* Section 1: Title & Category */}
        <div className="bg-[#141414] border border-gold/20 p-5 sm:p-6 rounded-xs space-y-4">
          <h2 className="text-base font-bold text-white tracking-tight flex items-center space-x-2 border-b border-white/10 pb-3">
            <Tag className="w-4 h-4 text-gold" />
            <span>1. Identity & Classification</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Title */}
            <div>
              <label className="block text-paper/70 uppercase tracking-widest text-[10px] mb-1 font-semibold">
                Piece Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Zahra Meenakari Navratan Choker"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="w-full bg-[#1C1C1C] border border-white/15 focus:border-gold px-3 py-2 text-paper rounded-xs text-xs focus:outline-none"
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-paper/70 uppercase tracking-widest text-[10px] mb-1 font-semibold">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const newCat = e.target.value as ProductCategory;
                  setCategory(newCat);
                  if (['jewelry', 'earrings', 'churi'].includes(newCat)) {
                    setHasComplimentaryItem(true);
                    setComplimentaryItemText('Adorous Signature Keepsake Box & Velvet Pouch');
                  } else {
                    setHasComplimentaryItem(false);
                  }
                }}
                className="w-full bg-[#1C1C1C] border border-white/15 focus:border-gold px-3 py-2 text-paper rounded-xs text-xs focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* URL Slug & Tagline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-paper/70 uppercase tracking-widest text-[10px] mb-1 font-semibold">
                URL Slug (Canonical Path) *
              </label>
              <div className="flex items-center space-x-1">
                <span className="text-paper/40 font-mono text-[11px]">/{category}/</span>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setIsSlugCustomized(true);
                  }}
                  className="flex-1 bg-[#1C1C1C] border border-white/15 focus:border-gold px-2.5 py-1.5 text-paper rounded-xs font-mono text-xs focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-paper/70 uppercase tracking-widest text-[10px] mb-1 font-semibold">
                Subtitle / Tagline
              </label>
              <input
                type="text"
                placeholder="e.g. Architectural micro-potli with antique zardozi"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full bg-[#1C1C1C] border border-white/15 focus:border-gold px-3 py-2 text-paper rounded-xs text-xs focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Pricing & Badges */}
        <div className="bg-[#141414] border border-gold/20 p-5 sm:p-6 rounded-xs space-y-4">
          <h2 className="text-base font-bold text-white tracking-tight flex items-center space-x-2 border-b border-white/10 pb-3">
            <Sparkles className="w-4 h-4 text-gold" />
            <span>2. BDT (৳) Pricing & Merchandising Ribbons</span>
          </h2>

          <ProductPricingEditor
            basePrice={basePrice}
            onBasePriceChange={setBasePrice}
            discount={discount}
            onDiscountChange={setDiscount}
            discountType={discountType}
            onDiscountTypeChange={setDiscountType}
            discountEnabled={discountEnabled}
            onDiscountEnabledChange={setDiscountEnabled}
          />

          {/* Ribbons */}
          <div className="pt-2 border-t border-white/5 flex flex-wrap items-center gap-6">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isNewDrop}
                onChange={(e) => setIsNewDrop(e.target.checked)}
                className="rounded-xs text-gold focus:ring-gold bg-[#1C1C1C] border-white/20"
              />
              <span className="text-paper/80 font-medium">Flag as "New Drop" Ribbon</span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isBestseller}
                onChange={(e) => setIsBestseller(e.target.checked)}
                className="rounded-xs text-gold focus:ring-gold bg-[#1C1C1C] border-white/20"
              />
              <span className="text-paper/80 font-medium">Flag as "Bestseller"</span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isGiftPick}
                onChange={(e) => setIsGiftPick(e.target.checked)}
                className="rounded-xs text-gold focus:ring-gold bg-[#1C1C1C] border-white/20"
              />
              <span className="text-paper/80 font-medium">Feature in "Curated Gifting"</span>
            </label>

            {category === 'churi' && (
              <div className="col-span-full mt-4 bg-[#181613] border-2 border-gold/40 rounded-xs p-5 sm:p-6 space-y-5 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 px-3 py-1 bg-gold/20 border-b border-l border-gold/40 text-[11px] font-mono text-gold uppercase tracking-wider font-semibold">
                  Churi Exclusive Suite
                </div>
                
                <div className="flex items-center space-x-2.5 border-b border-gold/20 pb-3">
                  <Sparkles className="w-5 h-5 text-gold shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-white tracking-wide">
                      Churi Ordering &amp; Customization Suite
                    </h3>
                    <p className="text-[12px] text-paper/60">
                      Configure multi-color, multi-size, and set tier pricing options for this bangles collection.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* 1. Multi-Color Toggle */}
                  <div className={`p-4 rounded-xs border transition-all ${
                    allowMultipleColors
                      ? 'bg-gold/10 border-gold/50 shadow-xs'
                      : 'bg-[#141414] border-white/10'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-white block">1. Multiple Colors</span>
                        <span className="text-[11px] text-paper/60 leading-snug block mt-0.5">
                          Allow customers to select & mix multiple colors while ordering
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={allowMultipleColors}
                        onChange={(e) => setAllowMultipleColors(e.target.checked)}
                        className="rounded-xs text-gold focus:ring-gold bg-[#1C1C1C] border-white/20 mt-0.5 h-4 w-4 cursor-pointer"
                      />
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded-[2px] font-medium ${
                        allowMultipleColors ? 'bg-gold/20 text-gold border border-gold/40' : 'bg-white/10 text-paper/60'
                      }`}>
                        {allowMultipleColors ? '✓ Multi-Color Allowed' : '✗ Single Color Only'}
                      </span>
                    </div>
                  </div>

                  {/* 2. Sizing & Multi-Size Toggle */}
                  <BangleSizingEditor
                    includeSizes={includeSizes}
                    onIncludeSizesChange={setIncludeSizes}
                    allowMultipleSizes={allowMultipleSizes}
                    onAllowMultipleSizesChange={setAllowMultipleSizes}
                    sizes={customSizes}
                    onSizesChange={setCustomSizes}
                  />
                </div>

                {/* 3. Bangle Set / Quantity Tier Pricing */}
                <BangleSetPricingEditor
                  hasSetPricing={hasSetPricing}
                  onHasSetPricingChange={setHasSetPricing}
                  setPricingBanner={setPricingBanner}
                  onSetPricingBannerChange={setSetPricingBanner}
                  setTiers={setTiers}
                  onSetTiersChange={setSetTiers}
                  showSetPriceInButtons={showSetPriceInButtons}
                  onShowSetPriceInButtonsChange={setShowSetPriceInButtons}
                  actualPricePosition={actualPricePosition}
                  onActualPricePositionChange={setActualPricePosition}
                  unitPriceHeaderPrompt={unitPriceHeaderPrompt}
                  onUnitPriceHeaderPromptChange={setUnitPriceHeaderPrompt}
                />
              </div>
            )}

            {/* Universal Custom Instructions Box Configuration (All Categories: Product Page & Cart) */}
            <div className="col-span-full mt-2">
              <ProductCustomInstructionsEditor
                category={category}
                hasCustomNote={hasCustomNote}
                onHasCustomNoteChange={setHasCustomNote}
                customNoteTitle={customNoteTitle}
                onCustomNoteTitleChange={setCustomNoteTitle}
                customNotePrompt={customNotePrompt}
                onCustomNotePromptChange={setCustomNotePrompt}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Still-Life Photography & Product Gallery */}
        <div className="bg-[#141414] border border-gold/20 p-5 sm:p-6 rounded-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center space-x-2">
              <ImageIcon className="w-4 h-4 text-gold" />
              <h2 className="text-base font-bold text-white tracking-tight">
                3. Still-Life Photography Showcase & Gallery
              </h2>
              <span className="text-[11px] px-2 py-0.5 bg-gold/15 text-gold border border-gold/30 rounded-xs font-mono font-medium">
                {galleryImages.length} {galleryImages.length === 1 ? 'Photo' : 'Photos'}
              </span>
            </div>

            {/* Mode Switcher */}
            <div className="flex items-center space-x-1 bg-[#1C1C1C] p-0.5 rounded-xs border border-white/10 text-[11px]">
              <button
                type="button"
                onClick={() => setImageMode('preset')}
                className={`px-3 py-1 rounded-xs transition-colors ${
                  imageMode === 'preset' ? 'bg-gold text-ink font-semibold' : 'text-paper/70 hover:text-paper'
                }`}
              >
                Atelier Presets
              </button>
              <button
                type="button"
                onClick={() => setImageMode('upload')}
                className={`px-3 py-1 rounded-xs transition-colors ${
                  imageMode === 'upload' ? 'bg-gold text-ink font-semibold' : 'text-paper/70 hover:text-paper'
                }`}
              >
                Local Upload
              </button>
              <button
                type="button"
                onClick={() => setImageMode('url')}
                className={`px-3 py-1 rounded-xs transition-colors ${
                  imageMode === 'url' ? 'bg-gold text-ink font-semibold' : 'text-paper/70 hover:text-paper'
                }`}
              >
                Custom URL
              </button>
            </div>
          </div>

          {/* Active Preview & Source Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Active Plinth Frame */}
            <div className="lg:col-span-4 space-y-2">
              <div className="relative aspect-[4/5] bg-[#DDD6CB] rounded-xs overflow-hidden border-2 border-gold/40 shadow-lg flex items-center justify-center">
                {activePreviewImage ? (
                  activePreviewImage.startsWith('data:') || activePreviewImage.startsWith('http') ? (
                    <img
                      src={activePreviewImage}
                      alt="Still Life Product Preview"
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        setErrorMsg('Could not load image. Please verify the URL or upload.');
                      }}
                    />
                  ) : (
                    <Image
                      src={activePreviewImage}
                      alt="Still Life Product Preview"
                      fill
                      sizes="260px"
                      className="object-cover"
                    />
                  )
                ) : (
                  <div className="text-center p-4 text-[#4A4036]">
                    <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <span className="text-[10px] font-medium uppercase tracking-wider block">No image selected</span>
                  </div>
                )}

                {/* Primary Cover Badge or Gallery Preview Badge */}
                <div className="absolute top-2 left-2 z-10">
                  {activePreviewImage === featuredImage ? (
                    <span className="bg-gold text-ink text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-xs shadow flex items-center space-x-1">
                      <Star className="w-2.5 h-2.5 fill-ink" />
                      <span>Primary Cover</span>
                    </span>
                  ) : (
                    <span className="bg-black/75 backdrop-blur-xs text-paper text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-xs border border-white/20">
                      Gallery Preview
                    </span>
                  )}
                </div>

                {/* Linked Colorway Tag if active photo is mapped to a color */}
                {(() => {
                  const linked = colorways.find((c) => c.image === activePreviewImage);
                  if (!linked) return null;
                  return (
                    <div className="absolute top-2 right-2 z-10 flex items-center space-x-1 bg-black/85 backdrop-blur-xs px-2 py-0.5 rounded-xs border border-white/20">
                      <span className="w-2.5 h-2.5 rounded-full border border-black/40" style={{ backgroundColor: linked.hex }} />
                      <span className="text-[9px] text-paper font-medium">{linked.name}</span>
                    </div>
                  );
                })()}

                {/* Backdrop Authenticity Footer */}
                <div className="absolute bottom-2 left-2 right-2 bg-black/70 backdrop-blur-xs text-gold text-[9px] px-2 py-1 rounded-xs uppercase tracking-widest text-center">
                  Still-Life Plinth Preview
                </div>
              </div>

              {/* Set as Cover action button if looking at secondary image */}
              {activePreviewImage !== featuredImage && (
                <button
                  type="button"
                  onClick={() => handleSetFeatured(activePreviewImage)}
                  className="w-full py-1.5 bg-[#1C1C1C] hover:bg-gold hover:text-ink text-gold border border-gold/40 text-[11px] font-medium rounded-xs transition-colors flex items-center justify-center space-x-1.5"
                >
                  <Star className="w-3 h-3" />
                  <span>Set as Primary Cover Photo</span>
                </button>
              )}
            </div>

            {/* Right: Sources & Gallery Grid */}
            <div className="lg:col-span-8 space-y-4">
              {/* Presets Grid */}
              {imageMode === 'preset' && (
                <div className="space-y-2 p-3 bg-[#1C1C1C] border border-white/10 rounded-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-paper/80 font-semibold block">
                      Add from Verified Atelier Still-Life Photos:
                    </span>
                    <span className="text-[10px] text-paper/50">Click to add to gallery</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                    {STILL_LIFE_PRESETS.map((preset, idx) => {
                      const isAdded = galleryImages.includes(preset.url);
                      const isCover = featuredImage === preset.url;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectPreset(preset.url)}
                          className={`p-2 bg-[#141414] border rounded-xs text-left transition-all flex flex-col space-y-1.5 relative ${
                            activePreviewImage === preset.url
                              ? 'border-gold ring-1 ring-gold/50 bg-[#252525]'
                              : 'border-white/10 hover:border-white/30'
                          }`}
                        >
                          <div className="relative aspect-square w-full bg-[#DDD6CB] rounded-xs overflow-hidden">
                            <Image
                              src={preset.url}
                              alt={preset.name}
                              fill
                              sizes="80px"
                              className="object-cover"
                            />
                            {isCover && (
                              <span className="absolute top-1 left-1 bg-gold text-ink text-[8px] font-bold px-1 rounded-xs">
                                Cover
                              </span>
                            )}
                            {isAdded && !isCover && (
                              <span className="absolute top-1 right-1 bg-emerald-600/90 text-white text-[8px] px-1 rounded-xs">
                                In Gallery
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-paper/80 font-medium line-clamp-1 block">
                            {preset.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Local Upload */}
              {imageMode === 'upload' && (
                <div className="space-y-3 p-4 bg-[#1C1C1C] border border-white/10 rounded-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-paper/80 font-semibold block">
                      Upload High-Resolution Photos (Select One or Multiple):
                    </span>
                    <span className="text-[10px] text-gold font-medium inline-flex items-center gap-1">
                      {isUploadingImages ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Optimizing &amp; uploading…</span>
                        </>
                      ) : (
                        'Multiple files supported · R2 CDN'
                      )}
                    </span>
                  </div>
                  <input
                    type="file"
                    accept="image/*,.heic,.heif"
                    multiple
                    disabled={isUploadingImages}
                    onChange={handleFileUpload}
                    className="block w-full text-xs text-paper/70 disabled:opacity-50 file:mr-4 file:py-2 file:px-4 file:rounded-xs file:border-0 file:text-xs file:font-semibold file:bg-gold file:text-ink hover:file:bg-gold-light cursor-pointer"
                  />
                  {uploadNotice && (
                    <p className="text-[11px] text-emerald-400 leading-relaxed">{uploadNotice}</p>
                  )}
                  <p className="text-[10px] text-paper/40 leading-relaxed">
                    Strict still-life policy: Photos must feature the product on a warm stone plinth, velvet display stand, or flat-lay tray. No human faces, models, or hands.
                  </p>
                </div>
              )}

              {/* URL Input */}
              {imageMode === 'url' && (
                <div className="space-y-3 p-4 bg-[#1C1C1C] border border-white/10 rounded-xs">
                  <span className="text-[11px] text-paper/80 font-semibold block">
                    Add Direct Image URL (ImageKit, Cloudinary, Unsplash, etc.):
                  </span>
                  <div className="flex space-x-2">
                    <input
                      type="url"
                      placeholder="https://media.adorousfashion.store/products/example.jpg"
                      value={customImageUrl}
                      onChange={(e) => setCustomImageUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomUrl();
                        }
                      }}
                      className="flex-1 bg-[#141414] border border-white/15 px-3 py-2 text-paper rounded-xs focus:border-gold focus:outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomUrl}
                      className="px-4 py-2 bg-gold hover:bg-gold-light text-ink text-xs font-semibold rounded-xs whitespace-nowrap transition-colors flex items-center space-x-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Gallery</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-paper/40 leading-relaxed">
                    Enter any valid image link and click "Add to Gallery" to append multiple photos consecutively.
                  </p>
                </div>
              )}

              {/* Interactive Product Gallery Strip */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5">
                    <Layers className="w-3.5 h-3.5 text-gold" />
                    <span className="text-[11px] text-paper/90 font-semibold">
                      Product Gallery ({galleryImages.length} {galleryImages.length === 1 ? 'photo' : 'photos'})
                    </span>
                  </div>
                  <span className="text-[10px] text-paper/50">
                    Click photo to preview · Star to set as Cover
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {galleryImages.map((img, idx) => {
                    const isCover = img === featuredImage;
                    const isActive = img === activePreviewImage;
                    const linkedCws = colorways.filter((cw) => cw.image === img);

                    return (
                      <div
                        key={idx}
                        onClick={() => setActivePreviewImage(img)}
                        className={`group relative aspect-[4/5] bg-[#DDD6CB] rounded-xs overflow-hidden border cursor-pointer transition-all ${
                          isActive
                            ? 'border-gold ring-2 ring-gold/60 shadow-md'
                            : 'border-white/15 hover:border-white/40'
                        }`}
                      >
                        {img.startsWith('data:') || img.startsWith('http') ? (
                          <img
                            src={img}
                            alt={`Gallery item ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Image
                            src={img}
                            alt={`Gallery item ${idx + 1}`}
                            fill
                            sizes="120px"
                            className="object-cover"
                          />
                        )}

                        {/* Top Badges & Actions */}
                        <div className="absolute top-1 inset-x-1 flex items-center justify-between z-10">
                          {isCover ? (
                            <span className="bg-gold text-ink text-[8px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-xs shadow flex items-center space-x-0.5">
                              <Star className="w-2 h-2 fill-ink" />
                              <span>Cover</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetFeatured(img);
                              }}
                              title="Set as Primary Cover Photo"
                              className="opacity-0 group-hover:opacity-100 bg-black/80 hover:bg-gold hover:text-ink text-paper text-[8px] px-1 py-0.5 rounded-xs transition-opacity"
                            >
                              Make Cover
                            </button>
                          )}

                          {galleryImages.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveImage(img);
                              }}
                              title="Remove from gallery"
                              className="opacity-0 group-hover:opacity-100 p-1 bg-black/80 hover:bg-red-500 text-white rounded-xs transition-opacity"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>

                        {/* Bottom Tag if linked to colorway */}
                        {linkedCws.length > 0 && (
                          <div className="absolute inset-x-0 bottom-0 bg-black/85 backdrop-blur-xs px-1.5 py-0.5 flex items-center space-x-1 z-10">
                            <span
                              className="w-2 h-2 rounded-full border border-black/40 shrink-0"
                              style={{ backgroundColor: linkedCws[0].hex }}
                            />
                            <span className="text-[8px] text-paper truncate font-medium">
                              {linkedCws.map((c) => c.name).join(', ')}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Colorways & Finishes with Image Synchronization */}
        <div className="bg-[#141414] border border-gold/20 p-5 sm:p-6 rounded-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-white/10 pb-3">
            <div className="flex items-center space-x-2">
              <Palette className="w-4 h-4 text-gold" />
              <h2 className="text-base font-bold text-white tracking-tight">
                4. Colorways & Finishes ({colorways.length})
              </h2>
            </div>
            <p className="text-[10px] text-paper/50">
              Each colorway can be synced to a specific photo from the gallery above.
            </p>
          </div>

          {/* Colorways Cards List */}
          <div className="space-y-2">
            {colorways.map((cw, idx) => {
              const isAssigned = !!cw.image;
              const isCurrentPreview = activePreviewImage === (cw.image || featuredImage);

              return (
                <div
                  key={idx}
                  onClick={() => handleSelectColorwayForPreview(cw)}
                  className={`p-3 bg-[#1C1C1C] border rounded-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                    isCurrentPreview
                      ? 'border-gold/60 ring-1 ring-gold/30 bg-[#222222]'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  {/* Left: Swatch & Name */}
                  <div className="flex items-center space-x-3 min-w-[200px]">
                    <span
                      className="w-5 h-5 rounded-full border border-black/40 shrink-0 shadow-xs"
                      style={{ backgroundColor: cw.hex }}
                    />
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-paper text-xs font-semibold">{cw.name}</span>
                        <span className="text-[10px] text-paper/40 font-mono">{cw.hex}</span>
                      </div>
                      <span className="text-[10px] text-gold/80 block">
                        Click card to preview photo
                      </span>
                    </div>
                  </div>

                  {/* Middle: Linked Photo Preview & Selector */}
                  <div
                    className="flex items-center space-x-2.5 flex-1 max-w-md bg-[#141414] p-1.5 rounded-xs border border-white/10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="relative w-8 h-10 bg-[#DDD6CB] rounded-xs overflow-hidden shrink-0 border border-white/20">
                      {(cw.image || featuredImage) ? (
                        (cw.image || featuredImage).startsWith('data:') || (cw.image || featuredImage).startsWith('http') ? (
                          <img
                            src={cw.image || featuredImage}
                            alt={cw.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Image
                            src={cw.image || featuredImage}
                            alt={cw.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        )
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#4A4036] text-[8px]">
                          None
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <label className="text-[9px] text-paper/50 uppercase tracking-wider block font-semibold">
                        Linked Photo:
                      </label>
                      <select
                        value={cw.image || ''}
                        onChange={(e) => handleColorwayImageChange(idx, e.target.value || undefined)}
                        className="w-full bg-[#1C1C1C] border border-white/15 px-2 py-1 text-paper rounded-xs text-[11px] focus:border-gold focus:outline-none"
                      >
                        <option value="">★ Primary Cover Photo (Default)</option>
                        {galleryImages.map((imgUrl, imgIdx) => (
                          <option key={imgIdx} value={imgUrl}>
                            Photo #{imgIdx + 1} {imgUrl === featuredImage ? '(Cover)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isAssigned && (
                      <button
                        type="button"
                        onClick={() => handleColorwayImageChange(idx, undefined)}
                        title="Reset to Cover Photo"
                        className="p-1 text-paper/40 hover:text-paper text-[10px] transition-colors"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center space-x-2 shrink-0 justify-end" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setColorways((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, inStock: c.inStock === false ? true : false } : c))
                        );
                      }}
                      className={`px-2 py-1 text-[10px] font-semibold rounded-xs border transition-colors flex items-center gap-1.5 ${
                        cw.inStock !== false
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40 hover:bg-emerald-900/60'
                          : 'bg-red-950/60 text-red-300 border-red-800/40 hover:bg-red-900/60'
                      }`}
                      title="Toggle variant in-stock status"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${cw.inStock !== false ? 'bg-emerald-400' : 'bg-red-400'}`} />
                      <span>{cw.inStock !== false ? 'In Stock' : 'Sold Out'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveColorway(idx)}
                      className="p-1.5 text-paper/40 hover:text-red-400 rounded-xs transition-colors"
                      title="Remove colorway"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add New Colorway Form */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
            <input
              type="text"
              placeholder="Color Name (e.g. Royal Ruby)"
              value={colorName}
              onChange={(e) => setColorName(e.target.value)}
              className="bg-[#1C1C1C] border border-white/15 px-3 py-1.5 text-paper rounded-xs focus:border-gold focus:outline-none text-xs flex-1 min-w-[150px]"
            />
            <div className="flex items-center space-x-1.5 bg-[#1C1C1C] border border-white/15 px-2 py-1 rounded-xs">
              <input
                type="color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                className="w-6 h-6 bg-transparent cursor-pointer border-0 p-0"
              />
              <span className="font-mono text-paper/70 text-[10px]">{colorHex}</span>
            </div>

            {/* Optional Image to link directly */}
            <select
              value={selectedColorImage}
              onChange={(e) => setSelectedColorImage(e.target.value)}
              className="bg-[#1C1C1C] border border-white/15 px-2.5 py-1.5 text-paper rounded-xs text-xs focus:border-gold focus:outline-none"
            >
              <option value="">Link Photo: Cover Photo</option>
              {galleryImages.map((imgUrl, imgIdx) => (
                <option key={imgIdx} value={imgUrl}>
                  Link: Photo #{imgIdx + 1} {imgUrl === featuredImage ? '(Cover)' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleAddColorway}
              className="px-3.5 py-1.5 bg-[#252525] hover:bg-gold hover:text-ink border border-white/10 text-gold rounded-xs transition-colors flex items-center space-x-1 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Colorway</span>
            </button>
          </div>
        </div>

        {/* Section 5: Story, Specifications & Pieces Included */}
        <div className="bg-[#141414] border border-gold/20 p-5 sm:p-6 rounded-xs space-y-5">
          <h2 className="text-base font-bold text-white tracking-tight flex items-center space-x-2 border-b border-white/10 pb-3">
            <span>5. Story, Craft Specifications & Piece Breakdown</span>
          </h2>

          {/* Description */}
          <div>
            <label className="block text-paper/70 uppercase tracking-widest text-[10px] mb-1 font-semibold">
              Craft Story / Aesthetic Description
            </label>
            <textarea
              rows={3}
              placeholder="Describe the historical inspiration, craftsmanship, metalwork, and heirloom packaging..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#1C1C1C] border border-white/15 focus:border-gold px-3 py-2 text-paper rounded-xs text-xs focus:outline-none leading-relaxed"
            />
          </div>

          {/* Specifications */}
          <CraftSpecificationsEditor details={details} onChange={setDetails} />

          {/* Pieces Included */}
          <div className="space-y-2 pt-2 border-t border-white/5">
            {(() => {
              const pieceInfo = getProductPieceInfo({
                name,
                category,
                piecesIncluded,
                complimentaryItem: hasComplimentaryItem ? complimentaryItemText : null,
              });
              const totalPcs = pieceInfo.displayPieces;
              return (
                <label className="block text-paper/70 uppercase tracking-widest text-[10px] font-semibold">
                  What&apos;s in the Box ({piecesIncluded.length} {piecesIncluded.length === 1 ? 'item' : 'items'}
                  {totalPcs > piecesIncluded.length ? ` · ${totalPcs} pcs total` : ''})
                </label>
              );
            })()}
            <div className="space-y-1.5">
              {piecesIncluded.map((p, idx) => (
                <div key={idx} className="flex items-center justify-between bg-[#1C1C1C] p-2 rounded-xs border border-white/5">
                  <span className="text-paper/80 flex-1">{p}</span>
                  <button
                    type="button"
                    onClick={() => handleRemovePiece(idx)}
                    className="text-paper/40 hover:text-red-400 transition-colors ml-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex space-x-2 pt-1">
              <input
                type="text"
                placeholder="e.g. 1x Wax-Sealed Certificate of Authenticity"
                value={newPieceText}
                onChange={(e) => setNewPieceText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPiece();
                  }
                }}
                className="flex-1 bg-[#1C1C1C] border border-white/15 px-3 py-1.5 text-paper rounded-xs focus:border-gold focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddPiece}
                className="px-3 py-1.5 bg-[#252525] hover:bg-[#303030] text-gold rounded-xs border border-white/10"
              >
                Add
              </button>
            </div>
          </div>

          {/* Complimentary Packaging / Gift Item */}
          <div className="space-y-3 pt-3 border-t border-white/5">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-paper/90 uppercase tracking-widest text-[10px] font-semibold">
                  Complimentary Packaging / Gift
                </label>
                <p className="text-[11px] text-paper/40">
                  Highlighted as a &quot;GIFT&quot; item in the &quot;What&apos;s in Your Package&quot; box on PDP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHasComplimentaryItem(!hasComplimentaryItem)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  hasComplimentaryItem ? 'bg-gold' : 'bg-white/10'
                }`}
                aria-label="Toggle complimentary item"
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-ink shadow ring-0 transition duration-200 ease-in-out ${
                    hasComplimentaryItem ? 'translate-x-4' : 'translate-x-0 bg-paper/60'
                  }`}
                />
              </button>
            </div>

            {hasComplimentaryItem && (
              <div className="space-y-2 bg-[#1C1C1C] p-3 rounded-xs border border-white/10">
                <input
                  type="text"
                  placeholder="e.g. Adorous Signature Keepsake Box & Velvet Pouch"
                  value={complimentaryItemText}
                  onChange={(e) => setComplimentaryItemText(e.target.value)}
                  className="w-full bg-[#141414] border border-white/15 px-3 py-1.5 text-paper text-xs rounded-xs focus:border-gold focus:outline-none"
                />

                {/* Preset Shortcut Chips */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-paper/40">Presets:</span>
                  <button
                    type="button"
                    onClick={() => setComplimentaryItemText('Adorous Signature Keepsake Box & Velvet Pouch')}
                    className="text-[10px] px-2 py-0.5 rounded-xs bg-white/5 hover:bg-white/10 text-paper/70 hover:text-gold transition-colors border border-white/5"
                  >
                    Keepsake Box & Velvet Pouch
                  </button>
                  <button
                    type="button"
                    onClick={() => setComplimentaryItemText('Adorous Signature Dust Bag & Care Card')}
                    className="text-[10px] px-2 py-0.5 rounded-xs bg-white/5 hover:bg-white/10 text-paper/70 hover:text-gold transition-colors border border-white/5"
                  >
                    Dust Bag & Care Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setComplimentaryItemText('Protective Travel Wrap Sleeve')}
                    className="text-[10px] px-2 py-0.5 rounded-xs bg-white/5 hover:bg-white/10 text-paper/70 hover:text-gold transition-colors border border-white/5"
                  >
                    Travel Wrap Sleeve
                  </button>
                  <button
                    type="button"
                    onClick={() => setComplimentaryItemText('')}
                    className="text-[10px] px-2 py-0.5 rounded-xs bg-white/5 hover:bg-red-500/10 text-paper/40 hover:text-red-400 transition-colors border border-white/5"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Section 6: Trust, Guarantee & Exchange Policy */}
        <ProductTrustPolicyEditor
          category={category}
          hasCustomTrustPolicy={hasCustomTrustPolicy}
          onHasCustomTrustPolicyChange={setHasCustomTrustPolicy}
          trustGuaranteeTitle={trustGuaranteeTitle}
          onTrustGuaranteeTitleChange={setTrustGuaranteeTitle}
          trustGuaranteeText={trustGuaranteeText}
          onTrustGuaranteeTextChange={setTrustGuaranteeText}
          trustExchangeTitle={trustExchangeTitle}
          onTrustExchangeTitleChange={setTrustExchangeTitle}
          trustExchangeText={trustExchangeText}
          onTrustExchangeTextChange={setTrustExchangeText}
          trustDeliveryTitle={trustDeliveryTitle}
          onTrustDeliveryTitleChange={setTrustDeliveryTitle}
          trustDeliveryText={trustDeliveryText}
          onTrustDeliveryTextChange={setTrustDeliveryText}
          showTrustGuarantee={showTrustGuarantee}
          onShowTrustGuaranteeChange={setShowTrustGuarantee}
          showTrustExchange={showTrustExchange}
          onShowTrustExchangeChange={setShowTrustExchange}
          showTrustDelivery={showTrustDelivery}
          onShowTrustDeliveryChange={setShowTrustDelivery}
        />

        {/* Submit Action Bar */}
        <div className="sticky bottom-4 z-30 p-4 bg-[#141414]/90 backdrop-blur-md border border-gold/40 rounded-xs shadow-2xl flex items-center justify-between gap-4">
          <Link
            href="/admin/inventory"
            className="px-4 py-2.5 bg-[#1C1C1C] hover:bg-[#252525] text-paper/70 border border-white/10 rounded-xs transition-colors"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={isPublishing}
            className="px-6 py-2.5 bg-gold hover:bg-gold-light disabled:opacity-50 text-ink font-semibold text-xs tracking-wider uppercase rounded-xs transition-colors shadow-md flex items-center space-x-2"
          >
            {isPublishing ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
                <span>Publishing Piece...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Publish to Catalogue</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
