'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { createOrder } from '@/app/actions/orderActions';
import { useCoupons } from '@/context/CouponsContext';
import { BANGLADESH_DISTRICTS, getDistrictDeliveryFee } from '@/data/districts';
import { CartItem } from '@/types';
import { useCustomerAuth } from '@/context/CustomerAuthContext';
import { useNewVisitorOffer, getItemComparePrice } from '@/context/NewVisitorOfferContext';
import { NEW_VISITOR_OFFER } from '@/data/newVisitorOffer';
import { saveDraftCheckoutAction } from '@/app/actions/draftActions';
import { getPaymentSettings } from '@/app/actions/paymentSettingsActions';
import { type PaymentSettingsData, DEFAULT_PAYMENT_SETTINGS } from '@/lib/paymentSettings';
import { formatPrice } from '@/lib/formatPrice';
import { isColorwayOutOfStock } from '@/lib/productStock';
import { canUseNextImage } from '@/lib/imageOptimization';
import CartItemNoteEditor from '@/components/cart/CartItemNoteEditor';
import {
  event as trackFbEvent,
  updateAdvancedMatching,
  getExternalId,
  readCookie,
} from '@/lib/fpixel';
import { trackBeginCheckout, trackPurchase } from '@/lib/gtag';
import {
  ShieldCheck,
  Truck,
  MessageCircle,
  ShoppingBag,
  ArrowRight,
  AlertCircle,
  HelpCircle,
  Lock,
  Clock,
  Sparkles,
  Tag,
  CheckCircle2,
  Check,
  Copy,
  X,
  MapPin,
  ChevronDown,
  Trash2,
  Plus,
  Minus
} from 'lucide-react';

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clearCart, updateQuantity, removeItem, addItem, updateItemColor, updateItemNote, refreshCart, hasOutOfStockItems } = useCart();
  const { validateCoupon, recordCouponUsage } = useCoupons();
  const { customer } = useCustomerAuth();
  const { isOfferActive, discountPercent, freeDelivery, isFreeDeliveryEligible, calculateDiscount, calculateCompareDiscount, markUsed, settings } = useNewVisitorOffer();

  // Authoritative background refresh of prices and stock on checkout mount
  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  // Persistent session ID for abandoned checkout recovery (persisted across visits via localStorage)
  const [draftSessionId, setDraftSessionId] = useState('');
  const isOrderSubmittingRef = useRef(false);
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const generateDraftSessionId = () =>
    'chk_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();

  const persistDraftSessionId = (sid: string) => {
    try {
      localStorage.setItem('adorous_draft_checkout_session', sid);
    } catch {}
    try {
      sessionStorage.setItem('adorous_draft_checkout_session', sid);
    } catch {}
  };

  const readStoredDraftSessionId = (): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      const fromLocal = localStorage.getItem('adorous_draft_checkout_session');
      if (fromLocal) return fromLocal;
    } catch {}
    try {
      return sessionStorage.getItem('adorous_draft_checkout_session');
    } catch {}
    return null;
  };

  const clearStoredDraftSessionId = () => {
    try {
      localStorage.removeItem('adorous_draft_checkout_session');
    } catch {}
    try {
      sessionStorage.removeItem('adorous_draft_checkout_session');
    } catch {}
  };

  useEffect(() => {
    let sid = readStoredDraftSessionId();
    if (!sid) {
      sid = generateDraftSessionId();
    }
    persistDraftSessionId(sid);
    setDraftSessionId(sid);
  }, []);

  // Track Meta Pixel InitiateCheckout
  useEffect(() => {
    if (items.length > 0) {
      trackFbEvent('InitiateCheckout', {
        content_type: 'product',
        num_items: items.reduce((sum, item) => sum + item.quantity, 0),
        content_ids: items.map((item) => item.product.id),
        contents: items.map((item) => ({
          id: item.product.id,
          quantity: item.quantity,
          item_price: item.product.price,
        })),
        value: subtotal,
        currency: 'BDT',
      });
      trackBeginCheckout({
        value: subtotal,
        items: items.map((item) => ({
          id: item.product.id,
          name: item.product.name,
          price: item.product.price,
          quantity: item.quantity,
        })),
      });
    }
  }, []);

  // Deletion Confirmation Modal State
  const [itemToDelete, setItemToDelete] = useState<CartItem | null>(null);

  // Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [isDistrictDropdownOpen, setIsDistrictDropdownOpen] = useState(false);
  const districtContainerRef = useRef<HTMLDivElement>(null);
  const [giftNote, setGiftNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bkash'>('cod');
  const [whatsappUpdates, setWhatsappUpdates] = useState(true);

  // Online Payment (bKash/Nagad) Settings & TrxID
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettingsData>(DEFAULT_PAYMENT_SETTINGS);
  const [transactionId, setTransactionId] = useState('');
  const [transactionIdError, setTransactionIdError] = useState<string | null>(null);
  const [copiedMfs, setCopiedMfs] = useState<string | null>(null);

  // Form Field Refs for Smooth Scrolling & Error Focus
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const districtInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLTextAreaElement>(null);
  const transactionInputRef = useRef<HTMLInputElement>(null);
  const transactionSectionRef = useRef<HTMLDivElement>(null);

  const handleSelectPaymentMethod = (method: 'cod' | 'bkash') => {
    setPaymentMethod(method);
    setTransactionIdError(null);
    if (errorMsg?.includes('Transaction ID')) {
      setErrorMsg(null);
    }
  };

  useEffect(() => {
    let isMounted = true;
    getPaymentSettings()
      .then((data) => {
        if (isMounted && data) {
          setPaymentSettings(data);
        }
      })
      .catch((err) => console.error('Failed to load payment settings:', err));
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCopyMfs = (num: string) => {
    if (!num) return;
    navigator.clipboard.writeText(num);
    setCopiedMfs(num);
    setTimeout(() => setCopiedMfs(null), 2000);
  };

  // Auto-fill from signed-in customer profile
  useEffect(() => {
    if (customer) {
      if (customer.fullName) setFullName(customer.fullName);
      if (customer.phone) {
        let p = customer.phone;
        if (p.startsWith('+880')) p = p.slice(4);
        else if (p.startsWith('880')) p = p.slice(3);
        else if (p.startsWith('0')) p = p.slice(1);
        setPhone(p);
      }
      if (customer.email) setEmail(customer.email);

      const defaultAddr = customer.savedAddresses?.find((a) => a.isDefault) || customer.savedAddresses?.[0];
      if (defaultAddr) {
        setAddress(defaultAddr.address || '');
        setSelectedDistrict(defaultAddr.district || '');
      } else {
        if (customer.address) setAddress(customer.address);
        if (customer.district) setSelectedDistrict(customer.district);
      }
    }
  }, [customer]);

  // Coupon State
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    freeShipping: boolean;
    description: string;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);

  // Errors & Submission
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Click outside to close district autocomplete
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (districtContainerRef.current && !districtContainerRef.current.contains(event.target as Node)) {
        setIsDistrictDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter districts based on query (matches name or division)
  const filteredDistricts = useMemo(() => {
    const query = selectedDistrict.trim().toLowerCase();
    if (!query) {
      return BANGLADESH_DISTRICTS;
    }
    return BANGLADESH_DISTRICTS.filter(
      (d) =>
        d.name.toLowerCase().includes(query) ||
        d.division.toLowerCase().includes(query)
    );
  }, [selectedDistrict]);

  // Base subtotal (sum of authentic base/compare prices)
  const baseSubtotal = useMemo(() => {
    return (items || []).reduce((sum, item) => {
      const cp = getItemComparePrice(item);
      const qty = Number(item.quantity) || 1;
      return sum + cp * qty;
    }, 0);
  }, [items]);

  // Admin discount: difference between base subtotal and selling subtotal
  const adminDiscountAmount = Math.max(0, Math.round(baseSubtotal - subtotal));
  const adminDiscountPercent = useMemo(() => {
    if (baseSubtotal <= 0 || adminDiscountAmount <= 0) return 0;
    if (items.length === 1 && items[0].product.discount && items[0].product.discountType === 'percent') {
      return Math.round(Number(items[0].product.discount));
    }
    return Math.round((adminDiscountAmount / baseSubtotal) * 100);
  }, [items, baseSubtotal, adminDiscountAmount]);

  const adminDiscountLabel = adminDiscountPercent > 0
    ? `Adorous Fashion ${adminDiscountPercent}% Discount`
    : 'Adorous Fashion Discount';

  // Shipping Fee & Discount Calculation (৳80 for Dhaka, ৳130 for others)
  const baseDistrictRate = getDistrictDeliveryFee(selectedDistrict);
  const isFreeDelivery = subtotal >= 2000;
  const baseShippingFee = isFreeDelivery ? 0 : baseDistrictRate;

  // --- New Visitor Offer vs Coupon: better total deal wins (not stacked) ---
  const couponDiscount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const { compareSubtotal, discountAmount: nvoDiscount, payableSubtotal: nvoPayable } = calculateCompareDiscount(items);
  const nvoGivesFreeDelivery = isFreeDeliveryEligible(subtotal);
  const nvoShippingFee = nvoGivesFreeDelivery ? 0 : baseShippingFee;
  const couponShippingFee = appliedCoupon?.freeShipping ? 0 : baseShippingFee;

  const couponPayable = Math.max(0, subtotal - couponDiscount);
  const nvoTotalCost = nvoPayable + nvoShippingFee;
  const couponTotalCost = couponPayable + couponShippingFee;

  // NVO applies when active, gives percentage discount or free delivery, and total customer cost <= coupon total
  const nvoHasBenefit = nvoDiscount > 0 || nvoGivesFreeDelivery;
  const useNvo = isOfferActive && nvoHasBenefit && nvoTotalCost <= couponTotalCost;
  const nvoFreeDeliveryApplied = useNvo && nvoGivesFreeDelivery;
  const shippingFee = useNvo ? nvoShippingFee : couponShippingFee;

  const isOnlineSelected = paymentMethod === 'bkash';
  const isOnlineEnabled = paymentSettings?.enabled ?? DEFAULT_PAYMENT_SETTINGS.enabled;
  const configuredDiscount =
    typeof paymentSettings?.onlineDiscountAmount === 'number'
      ? paymentSettings.onlineDiscountAmount
      : DEFAULT_PAYMENT_SETTINGS.onlineDiscountAmount;
  const onlineDiscount =
    isOnlineSelected && isOnlineEnabled && configuredDiscount > 0
      ? configuredDiscount
      : 0;

  const bkashNumber = paymentSettings?.bkashNumber || DEFAULT_PAYMENT_SETTINGS.bkashNumber;
  const bkashAccountType = paymentSettings?.bkashAccountType || DEFAULT_PAYMENT_SETTINGS.bkashAccountType;
  const nagadNumber = paymentSettings?.nagadNumber || DEFAULT_PAYMENT_SETTINGS.nagadNumber;
  const nagadAccountType = paymentSettings?.nagadAccountType || DEFAULT_PAYMENT_SETTINGS.nagadAccountType;
  const paymentInstructions = paymentSettings?.instructions || DEFAULT_PAYMENT_SETTINGS.instructions;

  const checkoutSubtotal = baseSubtotal;
  const totalDiscount = useNvo
    ? nvoDiscount
    : Math.round(adminDiscountAmount + couponDiscount);
  const grandTotal = Math.max(0, Math.round(checkoutSubtotal - totalDiscount - onlineDiscount + shippingFee));

  // Manual and onBlur save trigger
  const triggerDraftSave = useCallback(() => {
    if (isOrderSubmittingRef.current) return;
    if (!items || items.length === 0) return;

    const sid = draftSessionId || readStoredDraftSessionId();
    if (!sid) return;

    // Warm Meta Pixel Advanced Matching as customer enters contact info (hashed client-side)
    if (phone.trim() || email.trim() || fullName.trim() || selectedDistrict.trim()) {
      updateAdvancedMatching({
        customerId: customer?.id,
        fullName: fullName || undefined,
        phone: phone || undefined,
        email: email || undefined,
        district: selectedDistrict || undefined,
        country: 'bd',
      }).catch(() => {});
    }

    saveDraftCheckoutAction({
      sessionId: sid,
      customerUserId: customer?.id || null,
      fullName,
      phone,
      email,
      address,
      district: selectedDistrict,
      giftNote,
      paymentMethod: isOnlineSelected ? 'Online Payment (bKash/Nagad)' : 'Cash on Delivery',
      transactionId: isOnlineSelected ? transactionId : undefined,
      onlineDiscountAmount: onlineDiscount > 0 ? onlineDiscount : undefined,
      cartItems: (items || []).map((i) => ({
        product: {
          id: i.product.id,
          name: i.product.name,
          category: i.product.category,
          slug: i.product.slug,
          price: i.product.price,
          originalPrice: i.product.originalPrice,
          featuredImage: i.product.featuredImage,
        },
        selectedColor: i.selectedColor,
        selectedSize: i.selectedSize,
        selectedSet: i.selectedSet,
        customNote: i.customNote,
        quantity: i.quantity,
      })),
      subtotal: checkoutSubtotal,
      shippingFee,
      discountAmount: totalDiscount > 0 ? totalDiscount : undefined,
      couponCode: useNvo ? 'NEW_VISITOR' : appliedCoupon ? appliedCoupon.code : (adminDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined),
      grandTotal,
    })
      .then((res) => {
        if (res && 'rotateSession' in res && res.rotateSession && !isOrderSubmittingRef.current) {
          const freshSid = generateDraftSessionId();
          persistDraftSessionId(freshSid);
          setDraftSessionId(freshSid);
        }
      })
      .catch(() => {
        // Non-blocking draft auto-save
      });
  }, [
    draftSessionId,
    customer,
    fullName,
    phone,
    email,
    address,
    selectedDistrict,
    giftNote,
    paymentMethod,
    isOnlineSelected,
    transactionId,
    onlineDiscount,
    items,
    checkoutSubtotal,
    shippingFee,
    totalDiscount,
    useNvo,
    appliedCoupon,
    adminDiscountAmount,
    grandTotal,
  ]);

  // Auto-save draft checkout when user inputs info (debounced 600ms)
  useEffect(() => {
    if (isOrderSubmittingRef.current) return;
    if (!items || items.length === 0) return;

    const sid = draftSessionId || readStoredDraftSessionId();
    if (!sid) return;

    const timer = setTimeout(() => {
      draftSaveTimerRef.current = null;
      triggerDraftSave();
    }, 600);
    draftSaveTimerRef.current = timer;

    return () => {
      clearTimeout(timer);
      if (draftSaveTimerRef.current === timer) {
        draftSaveTimerRef.current = null;
      }
    };
  }, [triggerDraftSave, draftSessionId, items]);

  // Quantity and Item Removal Handlers
  const handleIncreaseQuantity = (item: CartItem) => {
    updateQuantity(item.product.id, item.selectedColor.id, item.quantity + 1, item.selectedSize, item.customNote, item.selectedSet);
  };

  const handleDecreaseQuantity = (item: CartItem) => {
    if (item.quantity > 1) {
      updateQuantity(item.product.id, item.selectedColor.id, item.quantity - 1, item.selectedSize, item.customNote, item.selectedSet);
    } else {
      // Trigger confirmation popup if reducing from 1 to 0
      setItemToDelete(item);
    }
  };

  const handleConfirmDelete = () => {
    if (itemToDelete) {
      removeItem(itemToDelete.product.id, itemToDelete.selectedColor.id, itemToDelete.selectedSize, itemToDelete.customNote, itemToDelete.selectedSet);
      setItemToDelete(null);
    }
  };

  // Close deletion modal with Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && itemToDelete) {
        setItemToDelete(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [itemToDelete]);

  // Automatically re-evaluate coupon if subtotal changes due to quantity updates
  useEffect(() => {
    if (appliedCoupon) {
      const result = validateCoupon(appliedCoupon.code, subtotal, baseShippingFee);
      if (result.isValid) {
        setAppliedCoupon({
          code: result.coupon!.code,
          discountAmount: result.discountAmount,
          freeShipping: result.freeShipping,
          description: result.coupon!.description,
        });
      } else {
        setAppliedCoupon(null);
        setCouponError(`Coupon removed: ${result.message}`);
      }
    }
  }, [subtotal, baseShippingFee]);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    setCouponSuccess(null);

    const result = validateCoupon(couponInput, subtotal, baseShippingFee);
    if (result.isValid) {
      setAppliedCoupon({
        code: result.coupon!.code,
        discountAmount: result.discountAmount,
        freeShipping: result.freeShipping,
        description: result.coupon!.description,
      });
      setCouponSuccess(result.message);
    } else {
      setCouponError(result.message);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponSuccess(null);
    setCouponError(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setTransactionIdError(null);

    // Prevent placing order if cart contains out of stock items
    if (hasOutOfStockItems) {
      setErrorMsg('One or more items in your bag are currently SOLD OUT. Please remove them before placing your order.');
      return;
    }

    // Validation with smooth scrolling & error focusing
    if (!fullName.trim()) {
      setErrorMsg('Please enter the recipient name.');
      fullNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      fullNameInputRef.current?.focus();
      return;
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 10) {
      setErrorMsg('Please enter a valid 11-digit Bangladesh phone number (e.g., 01712345678).');
      phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      phoneInputRef.current?.focus();
      return;
    }

    if (!selectedDistrict.trim()) {
      setErrorMsg('Please select or type your delivery district / city.');
      districtInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      districtInputRef.current?.focus();
      setIsDistrictDropdownOpen(true);
      return;
    }

    if (!address.trim()) {
      setErrorMsg('Please provide a complete delivery address (House, Road, Area).');
      addressInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      addressInputRef.current?.focus();
      return;
    }

    if (isOnlineSelected && !transactionId.trim()) {
      const msg = 'Please enter your bKash or Nagad Transaction ID (TrxID) to complete your order.';
      setErrorMsg(msg);
      setTransactionIdError(msg);

      if (transactionSectionRef.current) {
        transactionSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => {
        transactionInputRef.current?.focus();
      }, 300);
      return;
    }

    // Immediately block any pending or onBlur draft saves during submission
    isOrderSubmittingRef.current = true;
    if (draftSaveTimerRef.current) {
      clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }

    setIsSubmitting(true);

    const activeSid = draftSessionId || readStoredDraftSessionId();
    const resolvedFbExternalId = customer?.id || getExternalId() || activeSid || undefined;

    const orderData = {
      draftSessionId: activeSid || undefined,
      customerUserId: customer?.id || null,
      fbExternalId: resolvedFbExternalId,
      fbp: readCookie('_fbp'),
      fbc: readCookie('_fbc'),
      createdAt: new Date().toISOString(),
      customer: {
        fullName,
        phone: cleanPhone.startsWith('880') ? `+${cleanPhone}` : cleanPhone.startsWith('0') ? `+88${cleanPhone}` : `+880${cleanPhone}`,
        email: email || undefined,
        address,
        district: selectedDistrict,
        giftNote: giftNote || undefined,
        whatsappUpdates,
      },
      paymentMethod: isOnlineSelected ? 'Online Payment (bKash/Nagad)' : 'Cash on Delivery',
      transactionId: isOnlineSelected ? transactionId.trim() : undefined,
      onlineDiscountAmount: onlineDiscount > 0 ? onlineDiscount : undefined,
      codAmount: isOnlineSelected ? 0 : grandTotal,
      items,
      subtotal: checkoutSubtotal,
      shippingFee,
      discountAmount: totalDiscount > 0 ? totalDiscount : undefined,
      couponCode: useNvo ? 'NEW_VISITOR' : appliedCoupon ? appliedCoupon.code : (adminDiscountAmount > 0 ? 'STORE_DISCOUNT' : undefined),
      grandTotal,
    };

    try {
      const res = await createOrder(orderData);
      if (!res || !res.success || !res.order) {
        throw new Error(res?.error || 'Failed to place order. Please try again.');
      }

      const assignedOrderId = res.order.orderId;

      if (appliedCoupon && !useNvo) {
        recordCouponUsage(appliedCoupon.code);
      }
      if (useNvo) {
        markUsed();
      }

      // Draft conversion has already been committed atomically inside createOrder on the server.
      // Clear both React state and browser storage BEFORE clearing cart to prevent any post-order draft writes.
      clearStoredDraftSessionId();
      setDraftSessionId('');

      // Track Meta Pixel and GA4 Purchase event ONLY ONCE right here when order is confirmed
      const trackedKey = `adorous_fb_tracked_${assignedOrderId}`;
      const isAlreadyTracked =
        (typeof window !== 'undefined' && localStorage.getItem(trackedKey) === 'true') ||
        (typeof window !== 'undefined' && sessionStorage.getItem(trackedKey) === 'true');

      if (!isAlreadyTracked) {
        try {
          localStorage.setItem(trackedKey, 'true');
          sessionStorage.setItem(trackedKey, 'true');
        } catch (storageErr) {
          console.warn('Storage write error:', storageErr);
        }

        // Push hashed Manual Advanced Matching to Meta Pixel BEFORE firing Purchase
        // so browser Pixel (and any CAPI Gateway mirror) carries Phone, Name, City, Country, Email, External ID
        await updateAdvancedMatching({
          customerId: customer?.id,
          externalId: resolvedFbExternalId,
          fullName,
          phone: orderData.customer.phone,
          email: email || undefined,
          district: selectedDistrict,
          country: 'bd',
        });

        // Use server-validated order total so Browser Pixel and Server CAPI match 100%
        const authoritativeOrderValue =
          typeof res.order.grandTotal === 'number' && Number.isFinite(res.order.grandTotal)
            ? res.order.grandTotal
            : Number(grandTotal) || 0;

        // Fire Meta Pixel Purchase event with unique eventID (server CAPI already dispatched by createOrder)
        trackFbEvent(
          'Purchase',
          {
            content_type: 'product',
            content_ids: items.map((item) => item.product?.id || (item as any).id),
            contents: items.map((item) => ({
              id: item.product?.id || (item as any).id,
              quantity: item.quantity || 1,
              item_price: Number(item.product?.price || (item as any).price) || 0,
            })),
            value: authoritativeOrderValue,
            currency: 'BDT',
            num_items: items.reduce((sum, item) => sum + (item.quantity || 1), 0),
            order_id: assignedOrderId,
          },
          {
            eventID: assignedOrderId,
            skipCapi: true,
          }
        );

        // Fire Google Analytics 4 Purchase event
        trackPurchase({
          transactionId: assignedOrderId,
          value: authoritativeOrderValue,
          items: items.map((i) => ({
            id: i.product?.id || (i as any).id,
            name: i.product?.name || (i as any).name,
            price: Number(i.product?.price || (i as any).price) || 0,
            quantity: i.quantity || 1,
          })),
        });
      }

      const savedOrder = {
        ...orderData,
        orderId: assignedOrderId,
      };
      localStorage.setItem('adorous_last_order', JSON.stringify(savedOrder));

      // Clear cart
      clearCart();
      // Redirect to confirmation
      router.push(`/order-success/${assignedOrderId}`);
    } catch (err: any) {
      console.error(err);
      isOrderSubmittingRef.current = false;
      setIsSubmitting(false);
      setErrorMsg(err?.message || 'An unexpected error occurred while placing your order. Please try again.');
    }
  };

  // If bag is empty
  if (items.length === 0 && !isSubmitting) {
    return (
      <div className="min-h-[70vh] bg-paper flex items-center justify-center py-16 px-4">
        <div className="max-w-md w-full text-center space-y-4 p-8 border border-line bg-[#FAF7F0] rounded-xs shadow-xs">
          <div className="w-12 h-12 rounded-full bg-sand flex items-center justify-center mx-auto text-ink">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-serif text-ink">Your Bag is Empty</h2>
          <p className="text-xs text-text-muted leading-relaxed">
            You haven't added any luxury jewelry, churi stacks, or handbags yet. Explore our curated collections to proceed.
          </p>
          <div className="pt-2">
            <Link
              href="/shop"
              className="inline-flex items-center space-x-2 px-6 py-3 bg-gold hover:bg-gold-light text-ink font-semibold text-xs tracking-wider uppercase rounded-xs transition-all shadow-sm"
            >
              <span>Explore All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-paper min-h-screen">
      {/* Header Bar */}
      <section className="border-b border-line bg-[#F8F6F0] py-4 sm:py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-y-3 gap-x-4">
          <nav className="flex items-center space-x-2 text-[10px] sm:text-[11px] text-text-muted uppercase tracking-wider shrink-0">
            <Link href="/" className="hover:text-ink transition-colors">Home</Link>
            <span>/</span>
            <Link href="/shop" className="hover:text-ink transition-colors">Bag</Link>
            <span>/</span>
            <span className="text-ink font-medium">Checkout</span>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-emerald-800 bg-emerald-50 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full border border-emerald-200/60 shadow-sm shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            <span className="font-medium">Cash on Delivery (COD) <span className="hidden sm:inline">· Inspect Before You Pay</span></span>
          </div>
        </div>
      </section>

      {/* Main Checkout Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-32 lg:py-12">
        <form id="checkout-form" onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Left Column: Delivery Details & Mini Haul */}
          <div className="lg:col-span-7 space-y-5">
            {errorMsg && (
              <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xs flex items-start space-x-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <div>{errorMsg}</div>
              </div>
            )}

            {/* Customer Account / Fast Checkout Banner */}
            {customer ? (
              <div className="bg-gold/10 border border-gold/40 p-3.5 rounded-[2px] flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2.5">
                  <div className="w-7 h-7 rounded-full bg-gold/20 text-gold-deep border border-gold/40 flex items-center justify-center text-xs font-semibold uppercase shrink-0">
                    {customer.fullName.charAt(0)}
                  </div>
                  <div>
                    <span className="font-semibold text-ink">Welcome back, {customer.fullName}</span>
                    <span className="text-[11px] text-text-muted block">1-Click Fast Checkout active with saved delivery details.</span>
                  </div>
                </div>
                <Link href="/account/addresses" className="text-[11px] text-gold-deep hover:underline font-medium shrink-0 ml-2">
                  Saved addresses
                </Link>
              </div>
            ) : (
              <div className="bg-sand/60 border border-line p-3 rounded-[2px] flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2 text-text-muted">
                  <Lock className="w-3.5 h-3.5 text-gold-deep shrink-0" />
                  <span>Already have an account? <Link href="/account/login?redirect=/checkout" className="text-gold-deep font-semibold hover:underline">Sign In</Link> to auto-fill delivery details.</span>
                </div>
              </div>
            )}

            {/* Shipping Details Form Block */}
            <div className="bg-paper border border-line p-5 sm:p-7 rounded-[2px] shadow-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">

                {/* 1. Name */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-ink font-medium">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={fullNameInputRef}
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onBlur={triggerDraftSave}
                    placeholder="Enter your name"
                    className="w-full px-3.5 py-3 sm:py-3.5 bg-sand/30 border border-line text-ink focus:outline-none focus:border-gold rounded-xs placeholder:text-text-muted"
                  />
                </div>

                {/* 2. Phone Number */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-ink font-medium">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted font-medium select-none pointer-events-none">
                      +880
                    </span>
                    <input
                      ref={phoneInputRef}
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onBlur={triggerDraftSave}
                      placeholder="Enter your phone number"
                      className="w-full pl-16 pr-3.5 py-3 sm:py-3.5 bg-sand/30 border border-line text-ink focus:outline-none focus:border-gold rounded-xs placeholder:text-text-muted font-mono"
                    />
                  </div>
                </div>

                {/* 3. Division / District */}
                <div className="space-y-1 sm:col-span-2 relative" ref={districtContainerRef}>
                  <div className="flex items-center justify-between">
                    <label className="block text-ink font-medium">
                      Division / District <span className="text-red-500">*</span>
                    </label>
                  </div>
                  <div className="relative">
                    <input
                      ref={districtInputRef}
                      type="text"
                      required
                      value={selectedDistrict}
                      onChange={(e) => {
                        setSelectedDistrict(e.target.value);
                        setIsDistrictDropdownOpen(true);
                      }}
                      onFocus={() => setIsDistrictDropdownOpen(true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setIsDistrictDropdownOpen(false);
                      }}
                      placeholder="Choose division and district"
                      className="w-full px-3.5 py-3 sm:py-3.5 bg-sand/30 border border-line text-ink placeholder:text-text-muted focus:outline-none focus:border-gold rounded-xs transition-colors"
                      autoComplete="off"
                    />
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center space-x-1">
                      {selectedDistrict && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDistrict('');
                            setIsDistrictDropdownOpen(true);
                          }}
                          className="p-1 text-text-muted hover:text-ink transition-colors"
                          aria-label="Clear district input"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsDistrictDropdownOpen(!isDistrictDropdownOpen)}
                        className="p-1 text-text-muted hover:text-gold-deep transition-colors"
                        aria-label="Toggle district suggestions"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isDistrictDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Autocomplete Suggestions Popover */}
                  {isDistrictDropdownOpen && (
                    <div className="absolute z-50 left-0 right-0 top-[calc(100%+4px)] bg-paper border border-gold/40 rounded-xs shadow-xl max-h-60 overflow-y-auto divide-y divide-line/40 animate-in fade-in slide-in-from-top-1 duration-150">
                      {filteredDistricts.length > 0 ? (
                        filteredDistricts.map((dist) => {
                          const isSelected = selectedDistrict.trim().toLowerCase() === dist.name.toLowerCase();
                          const isSpecialRate = dist.deliveryFee === 80;
                          return (
                            <button
                              key={dist.name}
                              type="button"
                              onClick={() => {
                                setSelectedDistrict(dist.name);
                                setIsDistrictDropdownOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between transition-colors hover:bg-sand/70 ${isSelected ? 'bg-sand font-medium' : ''}`}
                            >
                              <div className="flex items-center space-x-2">
                                <span className="text-ink font-medium">{dist.name}</span>
                                <span className="text-[10px] text-text-muted">({dist.division} Division)</span>
                              </div>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-[2px] font-semibold tracking-wide ${isSpecialRate ? 'bg-gold/20 text-gold-deep border border-gold/40' : 'bg-sand text-text-muted border border-line'}`}>
                                ৳{dist.deliveryFee} Delivery
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="p-3 text-xs text-text-muted text-center">
                          <span>Custom location: <strong>&ldquo;{selectedDistrict}&rdquo;</strong></span>
                          <p className="text-[10px] text-gold-deep mt-1 font-medium">
                            {baseDistrictRate === 80 ? '৳80 Express Delivery (Dhaka)' : '৳130 Delivery'} applies
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Address */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-ink font-medium">
                    Address <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    ref={addressInputRef}
                    required
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    onBlur={triggerDraftSave}
                    placeholder="House, road and other address details"
                    className="w-full px-3.5 py-3 sm:py-3.5 bg-sand/30 border border-line text-ink focus:outline-none focus:border-gold rounded-xs placeholder:text-text-muted leading-relaxed"
                  />
                </div>
              </div>
            </div>

            {/* Mini Haul (Cart Items) moved to Left Column */}
            <div className="bg-paper border border-line p-5 sm:p-7 rounded-[2px] shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <ShoppingBag className="w-5 h-5 text-gold-dark shrink-0" />
                <h2 className="font-serif text-lg text-ink font-medium">
                  Order review
                </h2>
              </div>

              {/* Items Header */}
              <div className="hidden sm:flex justify-between items-center text-[11px] font-semibold text-text-muted uppercase tracking-wider px-2">
                <span className="flex-1">Product</span>
                <span className="w-32 text-center">Price</span>
                <span className="w-20 text-right">Quantity</span>
              </div>

              {/* Items List */}
              <div className="divide-y divide-line max-h-96 overflow-y-auto pr-1">
                {items.map((item, idx) => {
                  const itemKey = `${item.product.id}-${item.selectedColor.id}-${item.selectedSize || 'default'}-${item.selectedSet || 'default'}-${idx}`;
                  const isItemOos = isColorwayOutOfStock(item.product, item.selectedColor);
                  const baseUnitPrice = getItemComparePrice(item);
                  const baseLineTotal = baseUnitPrice * item.quantity;

                  // Calculate discounted unit price (after new visitor offer or regular store discount)
                  let discountedUnitPrice = Number(item.product.price) || 0;
                  if (useNvo) {
                    const pct = Math.max(0, Number(settings.discountPercent ?? 0));
                    if (pct > 0) {
                      const targetPrice = Math.round(baseUnitPrice * (1 - pct / 100));
                      discountedUnitPrice = Math.round(Math.min(Number(item.product.price) || targetPrice, targetPrice));
                    }
                  }

                  const discountedLineTotal = discountedUnitPrice * item.quantity;
                  const hasDiscount = baseLineTotal > discountedLineTotal;
                  const discountPct = hasDiscount
                    ? ((!useNvo || discountPercent <= 0) && (item.product as any).discountEnabled !== false && (item.product as any).discount && (item.product as any).discountType === 'percent'
                        ? Math.round(Number((item.product as any).discount))
                        : Math.round(((baseLineTotal - discountedLineTotal) / baseLineTotal) * 100))
                    : 0;

                  return (
                    <div key={itemKey} className={`py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 first:pt-0 ${isItemOos ? 'bg-red-50/20 p-2.5 rounded-xs border border-red-200/50' : ''}`}>
                      {/* Product Info */}
                      <div className="flex items-start space-x-3 min-w-0 flex-1">
                        <div className="relative w-12 h-14 bg-stone rounded-xs overflow-hidden shrink-0 border border-line">
                          {(() => {
                            const itemImg = item.selectedColor?.image || item.product?.featuredImage || '/images/hero/hero-still-life.jpg';
                            return !canUseNextImage(itemImg) ? (
                              <img src={itemImg} alt={item.product?.name || 'Product'} className="w-full h-full object-cover" />
                            ) : (
                              <Image src={itemImg} alt={item.product?.name || 'Product'} fill sizes="48px" className="object-cover" />
                            );
                          })()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-xs font-medium text-ink truncate block">
                              {item.product.name}
                            </h4>
                            {isItemOos && (
                              <span className="px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider bg-red-100 text-red-700 border border-red-200 rounded-xs">
                                SOLD OUT
                              </span>
                            )}
                          </div>
                          {isItemOos && (
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] text-red-600 font-medium">Sold out.</span>
                              <button
                                type="button"
                                onClick={() => setItemToDelete(item)}
                                className="text-[10px] text-red-600 hover:text-red-800 underline font-semibold"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                          <div className="text-[10px] text-text-muted flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                            {item.product.colorways && item.product.colorways.length > 1 ? (
                              <div className="relative inline-flex items-center">
                                <label htmlFor={`chk-color-select-${itemKey}`} className="sr-only">
                                  Change color
                                </label>
                                <div className="flex items-center gap-1 bg-sand/60 px-1.5 py-0.5 rounded border border-line/60 hover:border-gold/60 transition-colors">
                                  <span
                                    className="w-2 h-2 rounded-full border border-black/20 shrink-0"
                                    style={{ backgroundColor: item.selectedColor.hex }}
                                  />
                                  <select
                                    id={`chk-color-select-${itemKey}`}
                                    value={item.selectedColor.id}
                                    onChange={(e) => {
                                      const newC = item.product.colorways.find((c) => c.id === e.target.value);
                                      if (newC) {
                                        updateItemColor(item.product.id, item.selectedColor.id, newC, item.selectedSize, item.customNote, item.selectedSet);
                                      }
                                    }}
                                    className="bg-transparent text-[10px] font-medium text-ink pr-3 py-0 appearance-none cursor-pointer focus:outline-none"
                                  >
                                    {item.product.colorways.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name}
                                      </option>
                                    ))}
                                  </select>
                                  <ChevronDown className="w-2.5 h-2.5 text-text-muted pointer-events-none -ml-2.5" />
                                </div>
                              </div>
                            ) : (
                              <span className="flex items-center gap-1">
                                <span
                                  className="w-2 h-2 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: item.selectedColor.hex }}
                                />
                                <span className="truncate">{item.selectedColor.name}</span>
                              </span>
                            )}

                            {item.selectedSet && (
                              <span className="font-semibold text-gold-deep bg-sand/60 px-1 py-0.2 rounded border border-line/60">
                                Set: {item.selectedSet}
                              </span>
                            )}

                            {item.selectedSize && <span>· Size {item.selectedSize}</span>}

                            {/* Customer Custom Instructions / Order Note (Add or Edit at Checkout) */}
                            <CartItemNoteEditor
                              item={item}
                              compact
                              onSaveNote={(newNote) =>
                                updateItemNote(
                                  item.product.id,
                                  item.selectedColor.id,
                                  newNote,
                                  item.selectedSize,
                                  item.customNote,
                                  item.selectedSet
                                )
                              }
                            />

                            {/* + Add another color */}
                            {(() => {
                              const otherColors = (item.product.colorways || []).filter(
                                (c) => c.id !== item.selectedColor.id
                              );
                              if (otherColors.length === 0) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    addItem(item.product, otherColors[0], item.selectedSize, 1, item.customNote, item.selectedSet);
                                  }}
                                  className="text-[10px] text-gold-ink hover:text-gold-deep font-semibold underline flex items-center gap-0.5 ml-1"
                                  title={`Add ${otherColors[0].name} to order`}
                                >
                                  <span>+ Add {otherColors[0].name}</span>
                                </button>
                              );
                            })()}
                          </div>

                          {/* Mobile Quantity/Price Display */}
                          <div className="sm:hidden flex items-center justify-between mt-2.5 w-full gap-2">
                            <div className="min-w-0">
                              <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-ink tabular-nums">
                                  ৳{formatPrice(discountedLineTotal)}
                                </span>
                                {hasDiscount && (
                                  <>
                                    <span className="text-[10.5px] text-text-muted line-through tabular-nums">
                                      ৳{formatPrice(baseLineTotal)}
                                    </span>
                                    {discountPct > 0 && (
                                      <span className="text-[9.5px] font-bold text-[#9E2A2B] tracking-tight">
                                        ({discountPct}% off)
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                              {item.quantity > 1 && (
                                <span className="text-[9.5px] text-text-muted block mt-0.5 tabular-nums">
                                  ৳{formatPrice(discountedUnitPrice)} each
                                </span>
                              )}
                            </div>
                            <div className="flex items-center space-x-2 text-xs shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDecreaseQuantity(item)}
                                className="p-1 hover:bg-sand rounded-xs transition-colors"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-semibold tabular-nums">Qty: {item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => handleIncreaseQuantity(item)}
                                className="p-1 hover:bg-sand rounded-xs transition-colors"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Desktop Price */}
                      <div className="hidden sm:flex w-32 flex-col items-center justify-center shrink-0 text-center">
                        <div className="flex items-baseline justify-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-ink tabular-nums">
                            ৳{formatPrice(discountedLineTotal)}
                          </span>
                          {hasDiscount && (
                            <span className="text-[10px] text-text-muted line-through tabular-nums">
                              ৳{formatPrice(baseLineTotal)}
                            </span>
                          )}
                        </div>
                        {hasDiscount && discountPct > 0 && (
                          <span className="text-[9.5px] font-bold text-[#9E2A2B] tracking-tight mt-0.5">
                            ({discountPct}% off)
                          </span>
                        )}
                        {item.quantity > 1 && (
                          <span className="text-[9px] text-text-muted block mt-0.5 tabular-nums">
                            ৳{formatPrice(discountedUnitPrice)} each
                          </span>
                        )}
                      </div>

                      {/* Desktop Quantity Stepper */}
                      <div className="hidden sm:flex w-20 justify-end items-center space-x-2 shrink-0">
                        <span className="text-xs font-semibold tabular-nums">Qty: {item.quantity}</span>
                        {/* Optionally add +/- here for desktop too, keeping simple text to match screenshot layout */}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Coupon, Payment, Summary, Place Order */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-6 lg:sticky lg:top-24">

              {/* Promo / Coupon Section */}
              <div className="bg-paper border border-line p-5 rounded-[2px] shadow-xs">
                {appliedCoupon ? (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xs flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="font-mono font-bold text-xs text-emerald-900">
                            {appliedCoupon.code}
                          </span>
                          <span className="text-[10px] bg-emerald-200/60 text-emerald-800 px-1.5 py-0.2 rounded-xs font-semibold">
                            Applied
                          </span>
                        </div>
                        <p className="text-[10px] text-emerald-700 mt-0.5">
                          {appliedCoupon.description}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="text-emerald-700 hover:text-emerald-900 p-1 text-xs transition-colors"
                      title="Remove promo code"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <label className="text-xs font-medium text-ink shrink-0">Coupon:</label>
                      <div className="flex flex-1 items-center space-x-2">
                        <input
                          type="text"
                          placeholder="Enter your coupon code"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            setCouponError(null);
                          }}
                          className="flex-1 bg-sand/30 border border-line focus:border-gold px-3 py-2.5 text-xs text-ink font-mono tracking-wider uppercase rounded-[2px] focus:outline-none placeholder:text-text-muted/60 placeholder:normal-case"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          className="px-4 py-2.5 bg-sand hover:bg-black text-ink text-xs font-medium uppercase tracking-wider rounded-xs transition-colors shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                    {couponError && (
                      <p className="text-[11px] text-red-600 flex items-center space-x-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>{couponError}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Payment Method Section */}
              <div className="bg-paper border border-line p-5 rounded-[2px] shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <h2 className="font-medium text-sm text-ink">
                    Choose payment method
                  </h2>
                  {isOnlineEnabled && configuredDiscount > 0 && (
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full border border-emerald-300 shadow-2xs flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-700" />
                      Save ৳{formatPrice(configuredDiscount)} Online
                    </span>
                  )}
                </div>

                <div className="space-y-3 text-xs">
                  {/* Option A: Online Payment (bKash/Nagad) */}
                  <div
                    className={`border rounded-xs transition-all ${
                      paymentMethod === 'bkash'
                        ? 'border-gold bg-[#C5A880]/10 shadow-xs'
                        : 'border-line hover:border-line/80'
                    }`}
                  >
                    <label
                      onClick={() => handleSelectPaymentMethod('bkash')}
                      className="flex items-center justify-between p-3.5 cursor-pointer select-none"
                    >
                      <div className="flex items-center space-x-3">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'bkash'}
                          onChange={() => handleSelectPaymentMethod('bkash')}
                          className="accent-gold w-3.5 h-3.5 cursor-pointer"
                        />
                        <span className="font-semibold text-ink text-xs sm:text-sm">Online Payment (bKash/Nagad)</span>
                      </div>
                      {isOnlineEnabled && configuredDiscount > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-xs">
                            -৳{formatPrice(configuredDiscount)} OFF
                          </span>
                        </div>
                      )}
                    </label>

                    {/* Expandable MFS Payment Box */}
                    {paymentMethod === 'bkash' && (
                      <div className="px-3.5 pb-4 pt-1 border-t border-line/60 space-y-3 animate-in fade-in duration-150">
                        <p className="text-[11px] text-text-muted leading-relaxed">
                          {paymentInstructions}
                        </p>

                        {/* MFS Number Cards - Stacked for maximum clarity & luxury feel */}
                        <div className="space-y-2">
                          {/* bKash Card */}
                          <div className="p-2.5 bg-paper border border-[#DDD6CB] rounded-xs flex items-center justify-between shadow-2xs">
                            <div>
                              <span className="text-[9px] font-bold uppercase tracking-wider text-pink-700 block">
                                bKash · {bkashAccountType}
                              </span>
                              <span className="font-mono font-bold text-ink text-xs sm:text-sm tracking-wide select-all block mt-0.5">
                                {bkashNumber}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyMfs(bkashNumber)}
                              className="px-2.5 py-1 text-[10px] font-medium bg-sand/60 hover:bg-sand border border-line rounded-xs text-ink flex items-center gap-1 transition-colors cursor-pointer"
                              title="Copy bKash Number"
                            >
                              {copiedMfs === bkashNumber ? (
                                <>
                                  <Check className="w-2.5 h-2.5 text-emerald-700" />
                                  <span className="text-emerald-700 font-semibold">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* Nagad Card */}
                          <div className="p-2.5 bg-paper border border-[#DDD6CB] rounded-xs flex items-center justify-between shadow-2xs">
                            <div>
                              <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 block">
                                Nagad · {nagadAccountType}
                              </span>
                              <span className="font-mono font-bold text-ink text-xs sm:text-sm tracking-wide select-all block mt-0.5">
                                {nagadNumber}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyMfs(nagadNumber)}
                              className="px-2.5 py-1 text-[10px] font-medium bg-sand/60 hover:bg-sand border border-line rounded-xs text-ink flex items-center gap-1 transition-colors cursor-pointer"
                              title="Copy Nagad Number"
                            >
                              {copiedMfs === nagadNumber ? (
                                <>
                                  <Check className="w-2.5 h-2.5 text-emerald-700" />
                                  <span className="text-emerald-700 font-semibold">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Transaction ID Input */}
                        <div
                          ref={transactionSectionRef}
                          className={`space-y-1.5 pt-1 rounded-xs transition-all ${
                            transactionIdError
                              ? 'p-3 bg-red-50/70 border border-red-300 ring-2 ring-red-400/30'
                              : ''
                          }`}
                        >
                          <label className="text-[11px] font-semibold text-ink flex items-center justify-between">
                            <span className="flex items-center gap-1">
                              <span>Transaction ID (TrxID)</span>
                              <span className="text-red-500 font-bold">*</span>
                            </span>
                            {transactionIdError ? (
                              <span className="text-[10px] text-red-600 font-bold bg-red-100/90 border border-red-300 px-1.5 py-0.5 rounded-2xs flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-red-600 shrink-0" />
                                Required Field
                              </span>
                            ) : (
                              <span className="text-[10px] text-text-muted font-normal">
                                Required
                              </span>
                            )}
                          </label>
                          <input
                            ref={transactionInputRef}
                            type="text"
                            value={transactionId}
                            onChange={(e) => {
                              setTransactionId(e.target.value.toUpperCase());
                              setErrorMsg(null);
                              setTransactionIdError(null);
                            }}
                            placeholder="e.g. BL92A8ZK9P or 9H7..."
                            className={`w-full px-3 py-2.5 bg-paper rounded-xs text-ink font-mono font-bold text-xs placeholder:text-text-muted/60 placeholder:font-normal focus:outline-none transition-all ${
                              transactionIdError
                                ? 'border-2 border-red-500 focus:border-red-600 ring-2 ring-red-200 shadow-sm'
                                : 'border border-gold/70 focus:border-gold shadow-xs'
                            }`}
                          />
                          {transactionIdError ? (
                            <div className="flex items-start gap-1.5 text-red-700 bg-red-100/80 border border-red-300/80 p-2 rounded-xs text-[11px] font-medium leading-snug animate-in fade-in">
                              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                              <div>
                                <strong>Transaction ID is required:</strong> Please Send Money to our bKash or Nagad number above, then enter the TrxID here to place your order with ৳0 COD.
                              </div>
                            </div>
                          ) : (
                            <p className="text-[10px] text-text-muted leading-tight">
                              You are booking with <strong>0 COD</strong>. Our team will verify this Transaction ID after order placement.
                            </p>
                          )}
                        </div>

                        {/* Doorstep Cash Collection Banner (0 COD) */}
                        <div className="p-2.5 bg-emerald-50 border border-emerald-300/80 rounded-xs flex items-center justify-between text-xs mt-1">
                          <div className="flex items-center gap-1.5 text-emerald-900 font-medium">
                            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>Doorstep Cash Collection:</span>
                          </div>
                          <span className="font-bold text-emerald-800 text-xs tracking-wide">
                            ৳0 COD
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Option B: Cash on Delivery */}
                  <label
                    onClick={() => handleSelectPaymentMethod('cod')}
                    className={`flex items-center justify-between p-3.5 border rounded-xs cursor-pointer transition-all ${
                      paymentMethod === 'cod'
                        ? 'border-gold bg-sand/30 shadow-xs'
                        : 'border-line hover:border-line/80'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'cod'}
                        onChange={() => handleSelectPaymentMethod('cod')}
                        className="accent-gold w-3.5 h-3.5 cursor-pointer"
                      />
                      <span className="font-medium text-ink">Cash on Delivery</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Order Summary & Pricing */}
              <div className="bg-paper border border-line p-5 rounded-[2px] shadow-xs space-y-4 text-xs">
                <h2 className="font-medium text-sm text-ink border-b border-line pb-3">
                  Summary
                </h2>

                <div className="space-y-3">
                  <div className="flex justify-between text-ink">
                    <span>Product Price</span>
                    <span className="tabular-nums">৳{formatPrice(checkoutSubtotal)}</span>
                  </div>

                  {useNvo ? (
                    nvoDiscount > 0 && (
                      <div className="flex justify-between items-center text-emerald-700 font-medium">
                        <span className="flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {discountPercent > 0
                            ? `${settings?.discountReason?.trim() || settings?.timerLabel?.trim() || 'Special Storewide Offer'} ${discountPercent}% Off`
                            : adminDiscountLabel}
                        </span>
                        <span className="tabular-nums">-৳{formatPrice(nvoDiscount)}</span>
                      </div>
                    )
                  ) : (
                    <>
                      {adminDiscountAmount > 0 && (
                        <div className="flex justify-between items-center text-emerald-700 font-medium">
                          <span>{adminDiscountLabel}</span>
                          <span className="tabular-nums">-৳{formatPrice(adminDiscountAmount)}</span>
                        </div>
                      )}

                      {couponDiscount > 0 && appliedCoupon && (
                        <div className="flex justify-between items-center text-emerald-700 font-medium">
                          <span>Promo Discount ({appliedCoupon.code})</span>
                          <span className="tabular-nums">-৳{formatPrice(couponDiscount)}</span>
                        </div>
                      )}
                    </>
                  )}

                  {/* Online Payment Discount */}
                  {onlineDiscount > 0 && (
                    <div className="flex justify-between items-center text-emerald-800 bg-emerald-50/90 border border-emerald-200/80 px-2.5 py-1.5 rounded-xs font-semibold shadow-2xs">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Online Payment Discount (bKash/Nagad)</span>
                      </span>
                      <span className="tabular-nums font-bold text-emerald-700">-৳{formatPrice(onlineDiscount)}</span>
                    </div>
                  )}

                  {/* Hint when both NVO and coupon exist but NVO wins */}
                  {useNvo && appliedCoupon && (couponDiscount > 0 || appliedCoupon.freeShipping) && (
                    <p className="text-[10px] text-text-muted italic">
                      Your {(settings?.discountReason?.trim() || settings?.timerLabel?.trim() || 'special offer').toLowerCase()} gives a better overall deal than coupon &ldquo;{appliedCoupon.code}&rdquo;
                    </p>
                  )}
                  {/* Hint when coupon is better than NVO */}
                  {!useNvo && isOfferActive && nvoHasBenefit && appliedCoupon && (couponDiscount > 0 || appliedCoupon.freeShipping) && (
                    <p className="text-[10px] text-text-muted italic">
                      Your coupon gives a better overall deal than the {(settings?.discountReason?.trim() || settings?.timerLabel?.trim() || 'special offer').toLowerCase()}
                    </p>
                  )}

                  <div className="flex justify-between items-center text-ink gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span>Shipping Fee</span>
                      {nvoFreeDeliveryApplied && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded-xs">
                          <Truck className="w-2.5 h-2.5 shrink-0" />
                          <span>{settings?.discountReason?.trim() || settings?.timerLabel?.trim() || 'Special Offer'}</span>
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums flex items-center gap-1.5 shrink-0">
                      {shippingFee === 0 && (isFreeDelivery || appliedCoupon?.freeShipping || nvoFreeDeliveryApplied) ? (
                        <>
                          {nvoFreeDeliveryApplied && !isFreeDelivery && selectedDistrict && baseDistrictRate > 0 && (
                            <span className="text-text-muted line-through text-[11px]">৳{baseDistrictRate}</span>
                          )}
                          <span className="text-emerald-700 font-semibold uppercase">Free</span>
                        </>
                      ) : selectedDistrict ? (
                        `৳${shippingFee}`
                      ) : (
                        <span className="text-text-muted">Select an address first</span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Total Payable (Always shown here on Desktop, also shown here on Mobile to preserve normal flow) */}
                <div className="border-t border-line/80 pt-4 space-y-1.5">
                  <div className="flex justify-between items-center font-semibold text-sm">
                    <span>Total Payable</span>
                    <span className="tabular-nums">
                      {selectedDistrict ? `৳${formatPrice(grandTotal)}` : <span className="text-xs font-normal">Pending address</span>}
                    </span>
                  </div>

                  {/* 0 COD status notice */}
                  {isOnlineSelected && (
                    <div className="flex justify-between items-center text-[11px] text-emerald-700 font-semibold pt-1">
                      <span>Doorstep Cash Collection:</span>
                      <span className="uppercase tracking-wider">৳0 COD (Paid Online)</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 6. Gift Note Section */}
              <div className="bg-paper  border border-line p-5 rounded-[2px] shadow-xs space-y-3">
                <label className="text-ink font-medium text-sm">
                  Special Instructions
                  <span className="text-text-muted text-[10px] ml-1 sm:inline mt-0.5 sm:mt-0">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="Write a message..."
                  className="w-full px-3.5 py-2.5 bg-sand/30 border border-line text-ink text-xs focus:outline-none focus:border-gold rounded-xs placeholder:text-text-muted leading-relaxed"
                />
              </div>

              {/* Sold Out Notice above Desktop Button */}
              {hasOutOfStockItems && (
                <div className="hidden lg:flex p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-xs items-center space-x-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <div className="font-medium leading-snug">
                    Your bag contains SOLD OUT items. Please remove them before placing your order.
                  </div>
                </div>
              )}

              {/* Error Notice above Desktop Button */}
              {errorMsg && (
                <div className="hidden lg:flex p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-xs items-start space-x-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <div className="font-medium leading-snug">{errorMsg}</div>
                </div>
              )}

              {/* Desktop Submit Button (Hidden on Mobile) */}
              <button
                type="submit"
                disabled={isSubmitting || hasOutOfStockItems}
                className="hidden lg:flex w-full py-4 bg-gold hover:bg-gold-light disabled:opacity-50 text-ink font-semibold text-xs tracking-wider uppercase rounded-xs transition-all items-center justify-center space-x-2 shadow-md disabled:cursor-not-allowed"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {isSubmitting
                    ? 'Processing Order...'
                    : hasOutOfStockItems
                    ? 'Cannot Place Order (Items SOLD OUT)'
                    : `Place Order (৳${formatPrice(grandTotal)})`}
                </span>
              </button>
            </div>
          </div>
        </form>

        {/* Mobile Sticky Footer (Hidden on Desktop) */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-paper px-4 py-3 sm:p-4 border-t border-line shadow-[0_-8px_16px_rgba(0,0,0,0.04)] z-[9999] space-y-2.5 pb-safe">
          {hasOutOfStockItems && (
            <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 text-[11px] rounded-xs flex items-center space-x-2 animate-in fade-in">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
              <div className="font-medium leading-tight">
                Your bag contains SOLD OUT items. Remove them to place order.
              </div>
            </div>
          )}
          {errorMsg && (
            <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 text-[11px] rounded-xs flex items-start space-x-2 animate-in fade-in">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" />
              <div className="font-medium leading-tight">{errorMsg}</div>
            </div>
          )}
          <div className="flex justify-between items-center font-semibold text-sm">
            <span>Total Payable</span>
            <span className="tabular-nums">
              {selectedDistrict ? `৳${formatPrice(grandTotal)}` : <span className="text-xs font-normal text-text-muted">Pending address</span>}
            </span>
          </div>
          <button
            type="submit"
            form="checkout-form"
            disabled={isSubmitting || hasOutOfStockItems}
            className="w-full py-4 bg-gold hover:bg-gold-light disabled:opacity-50 text-ink font-semibold text-xs tracking-wider uppercase rounded-xs transition-all flex items-center justify-center space-x-2 shadow-md disabled:cursor-not-allowed"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {isSubmitting
                ? 'Processing Order...'
                : hasOutOfStockItems
                ? 'Cannot Place Order (Items SOLD OUT)'
                : `Place Order (৳${formatPrice(grandTotal)})`}
            </span>
          </button>
        </div>
      </main>

      {/* Delete Item Confirmation Popup Modal */}
      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setItemToDelete(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-item-dialog-title"
        >
          <div
            className="bg-paper border border-gold/40 rounded-xs shadow-2xl max-w-sm w-full p-5 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 id="delete-item-dialog-title" className="font-serif text-lg font-medium text-ink">
                  Remove from Order?
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Are you sure you want to remove this piece from your bag?
                </p>
              </div>
            </div>

            {/* Item Preview Card */}
            <div className="p-3 bg-sand/40 border border-line rounded-xs flex items-center space-x-3">
              <div className="relative w-12 h-14 bg-stone rounded-xs overflow-hidden shrink-0 border border-line">
                {(() => {
                  const itemImg = itemToDelete.selectedColor?.image || itemToDelete.product.featuredImage;
                  return itemImg.startsWith('data:') || itemImg.startsWith('http') ? (
                    <img src={itemImg} alt={itemToDelete.product.name} className="w-full h-full object-cover" />
                  ) : (
                    <Image src={itemImg} alt={itemToDelete.product.name} fill sizes="48px" className="object-cover" />
                  );
                })()}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-medium text-ink truncate">
                  {itemToDelete.product.name}
                </h4>
                <div className="text-[10px] text-text-muted flex items-center gap-1.5 mt-0.5">
                  <span
                    className="w-2 h-2 rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: itemToDelete.selectedColor.hex }}
                  />
                  <span className="truncate">{itemToDelete.selectedColor.name}</span>
                  {itemToDelete.selectedSet && <span>· Set {itemToDelete.selectedSet}</span>}
                  {itemToDelete.selectedSize && <span>· Size {itemToDelete.selectedSize}</span>}
                </div>
                {(() => {
                  const baseTotal = getItemComparePrice(itemToDelete) * itemToDelete.quantity;
                  const sellTotal = (Number(itemToDelete.product.price) || 0) * itemToDelete.quantity;
                  const hasDisc = baseTotal > sellTotal;
                  return (
                    <div className="flex items-baseline gap-1.5 mt-1 text-xs tabular-nums">
                      <span className="font-semibold text-ink">
                        Qty: {itemToDelete.quantity} · ৳{formatPrice(sellTotal)}
                      </span>
                      {hasDisc && (
                        <span className="text-[10px] text-text-muted line-through">
                          ৳{formatPrice(baseTotal)}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end space-x-2.5 pt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 bg-paper hover:bg-sand border border-line text-ink text-xs font-medium uppercase tracking-wider rounded-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs transition-colors shadow-xs"
              >
                Remove Item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
