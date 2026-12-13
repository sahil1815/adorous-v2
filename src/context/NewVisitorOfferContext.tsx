'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { getWelcomeOfferSettings } from '@/app/actions/welcomeOfferActions';
import {
  WelcomeOfferSettingsData,
  DEFAULT_WELCOME_OFFER_SETTINGS,
} from '@/data/newVisitorOffer';

// ── Persistent Storage Keys (First Visit Only Mode) ───────────────
const LS_START_TS   = 'adorous_nvo_startTimestamp';   // epoch ms when offer countdown started
const LS_SHOWN      = 'adorous_nvo_shown';            // offer was shown & activated
const LS_DISMISSED  = 'adorous_nvo_dismissed';        // modal was closed/dismissed
const LS_USED       = 'adorous_nvo_used';             // offer was redeemed (one-time)

// ── Persistent Storage Keys (Every Visit Mode - Wall-clock timed) ─
const LS_EVO_START_TS   = 'adorous_evo_start_ts';     // epoch ms when offer countdown started
const LS_EVO_SHOWN      = 'adorous_evo_shown';        // offer was shown & activated
const LS_EVO_DISMISSED  = 'adorous_evo_dismissed';    // modal was closed/dismissed
const LS_EVO_USED       = 'adorous_evo_used';         // offer was redeemed (during this window)

// ── Shared Session Keys ───────────────────────────────────────────
const SS_ACTIVE_MS           = 'adorous_nvo_session_active_ms';     // active continuous ms accumulated
const SS_PREVIEW_MODE        = 'adorous_nvo_preview';              // test mode flag
const SS_PREVIEW_SHOWN       = 'adorous_nvo_preview_shown';
const SS_PREVIEW_START_TS    = 'adorous_nvo_preview_start_ts';
const SS_PREVIEW_DISMISSED   = 'adorous_nvo_preview_dismissed';
const SS_PREVIEW_USED        = 'adorous_nvo_preview_used';

export interface DiscountCalculableItem {
  product: {
    price: number;
    originalPrice?: number | null;
  };
  quantity: number;
}

export function getItemComparePrice(item: { product: { price: number; originalPrice?: number | null } }): number {
  const price = Number(item.product.price) || 0;
  const originalPrice = item.product.originalPrice ? Number(item.product.originalPrice) : null;
  return originalPrice && originalPrice > price ? originalPrice : price;
}

export interface NewVisitorOfferContextType {
  /** Whether the welcome modal should be visible */
  isModalOpen: boolean;
  /** Whether the countdown is active and the discount applies */
  isOfferActive: boolean;
  /** Seconds remaining in the countdown (0 when expired) */
  remainingSeconds: number;
  /** The discount percentage from DB/config */
  discountPercent: number;
  /** Whether complimentary free delivery is included with this offer */
  freeDelivery: boolean;
  /** Whether free delivery from this offer currently applies for a given selling subtotal */
  isFreeDeliveryEligible: (sellingSubtotal: number) => boolean;
  /** Active offer mode: 'EVERY_VISIT' or 'FIRST_VISIT_ONLY' */
  offerMode: WelcomeOfferSettingsData['offerMode'];
  /** Active offer system: 'FLOATING_POPUP' or 'DIRECT_DISCOUNT' */
  offerType: WelcomeOfferSettingsData['offerType'];
  /** Discount reason shown in cart and checkout */
  discountReason: string;
  /** Current offer settings */
  settings: WelcomeOfferSettingsData;
  /** Whether current session is in admin preview/test mode */
  isPreviewMode: boolean;
  /** Dismiss the modal (discount stays active) */
  dismissModal: () => void;
  /** Calculate flat discount amount for cart items or subtotal */
  calculateDiscount: (itemsOrSubtotal: DiscountCalculableItem[] | number) => number;
  /** Calculate compare subtotal, discount amount from compare price, and payable subtotal */
  calculateCompareDiscount: (items: DiscountCalculableItem[]) => {
    compareSubtotal: number;
    discountAmount: number;
    payableSubtotal: number;
  };
  /** Mark the offer as redeemed (call after successful order) */
  markUsed: () => void;
  /** Force trigger test offer (preview mode helper) */
  resetPreviewOffer: () => void;
}

const NewVisitorOfferContext = createContext<NewVisitorOfferContextType | undefined>(undefined);

export function NewVisitorOfferProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<WelcomeOfferSettingsData>(DEFAULT_WELCOME_OFFER_SETTINGS);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isOfferActive, setIsOfferActive] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const delayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const settingsLoadedRef = useRef(false);

  // ── Helper: Clear expired or reset Every Visit offer state ───────
  const clearEvoOfferState = () => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(LS_EVO_SHOWN);
      localStorage.removeItem(LS_EVO_START_TS);
      localStorage.removeItem(LS_EVO_DISMISSED);
      localStorage.removeItem(LS_EVO_USED);
      sessionStorage.removeItem(SS_ACTIVE_MS);
      // Clean legacy session keys if present
      sessionStorage.removeItem('adorous_evo_shown');
      sessionStorage.removeItem('adorous_evo_start_ts');
      sessionStorage.removeItem('adorous_evo_dismissed');
      sessionStorage.removeItem('adorous_evo_used');
    } catch {}
  };

  // ── Helper: Read storage based on preview mode & offer mode ────
  const getStorageItem = useCallback(
    (
      key: 'used' | 'shown' | 'dismissed' | 'startTs',
      preview: boolean,
      mode: WelcomeOfferSettingsData['offerMode'] = 'EVERY_VISIT'
    ): string | null => {
      if (typeof window === 'undefined') return null;
      try {
        if (preview) {
          if (key === 'used') return sessionStorage.getItem(SS_PREVIEW_USED);
          if (key === 'shown') return sessionStorage.getItem(SS_PREVIEW_SHOWN);
          if (key === 'dismissed') return sessionStorage.getItem(SS_PREVIEW_DISMISSED);
          if (key === 'startTs') return sessionStorage.getItem(SS_PREVIEW_START_TS);
          return null;
        }

        if (mode === 'FIRST_VISIT_ONLY') {
          if (key === 'used') return localStorage.getItem(LS_USED);
          if (key === 'shown') return localStorage.getItem(LS_SHOWN);
          if (key === 'dismissed') return localStorage.getItem(LS_DISMISSED);
          if (key === 'startTs') return localStorage.getItem(LS_START_TS);
          return null;
        }

        // Mode: EVERY_VISIT (persistent wall-clock countdown across closes, auto-resets when expired)
        if (key === 'used') return localStorage.getItem(LS_EVO_USED);
        if (key === 'shown') return localStorage.getItem(LS_EVO_SHOWN);
        if (key === 'dismissed') return localStorage.getItem(LS_EVO_DISMISSED);
        if (key === 'startTs') return localStorage.getItem(LS_EVO_START_TS);
        return null;
      } catch {
        return null;
      }
    },
    []
  );

  // ── Helper: Set storage based on preview mode & offer mode ─────
  const setStorageItem = useCallback(
    (
      key: 'used' | 'shown' | 'dismissed' | 'startTs',
      value: string,
      preview: boolean,
      mode: WelcomeOfferSettingsData['offerMode'] = 'EVERY_VISIT'
    ) => {
      if (typeof window === 'undefined') return;
      try {
        if (preview) {
          if (key === 'used') sessionStorage.setItem(SS_PREVIEW_USED, value);
          if (key === 'shown') sessionStorage.setItem(SS_PREVIEW_SHOWN, value);
          if (key === 'dismissed') sessionStorage.setItem(SS_PREVIEW_DISMISSED, value);
          if (key === 'startTs') sessionStorage.setItem(SS_PREVIEW_START_TS, value);
          return;
        }

        if (mode === 'FIRST_VISIT_ONLY') {
          if (key === 'used') localStorage.setItem(LS_USED, value);
          if (key === 'shown') localStorage.setItem(LS_SHOWN, value);
          if (key === 'dismissed') localStorage.setItem(LS_DISMISSED, value);
          if (key === 'startTs') localStorage.setItem(LS_START_TS, value);
          return;
        }

        // Mode: EVERY_VISIT (persistent wall-clock timer)
        if (key === 'used') localStorage.setItem(LS_EVO_USED, value);
        if (key === 'shown') localStorage.setItem(LS_EVO_SHOWN, value);
        if (key === 'dismissed') localStorage.setItem(LS_EVO_DISMISSED, value);
        if (key === 'startTs') localStorage.setItem(LS_EVO_START_TS, value);
      } catch {
        // storage unavailable / quota exceeded
      }
    },
    []
  );

  // ── 1. Fetch DB Settings and Detect Preview Mode on Mount ────────
  useEffect(() => {
    let isCancelled = false;

    async function init() {
      // Check for preview mode in URL params or sessionStorage
      let isPreview = false;
      if (typeof window !== 'undefined') {
        try {
          const urlParams = new URLSearchParams(window.location.search);
          if (urlParams.get('adorous_preview_nvo') === '1') {
            isPreview = true;
            sessionStorage.setItem(SS_PREVIEW_MODE, 'true');
          } else if (sessionStorage.getItem(SS_PREVIEW_MODE) === 'true') {
            isPreview = true;
          }
        } catch {
          // ignore
        }
      }
      setIsPreviewMode(isPreview);

      try {
        const res = await fetch('/api/welcome-offer');
        const data = await res.json();
        const dbSettings = data?.settings || DEFAULT_WELCOME_OFFER_SETTINGS;
        if (!isCancelled) {
          setSettings(dbSettings);
          settingsLoadedRef.current = true;
          startOfferLifecycle(dbSettings, isPreview);
        }
      } catch (err) {
        console.warn('Failed to load welcome offer settings from API, falling back:', err);
        if (!isCancelled) {
          try {
            const fallbackSettings = await getWelcomeOfferSettings();
            setSettings(fallbackSettings || DEFAULT_WELCOME_OFFER_SETTINGS);
            settingsLoadedRef.current = true;
            startOfferLifecycle(fallbackSettings || DEFAULT_WELCOME_OFFER_SETTINGS, isPreview);
          } catch {
            setSettings(DEFAULT_WELCOME_OFFER_SETTINGS);
            settingsLoadedRef.current = true;
            startOfferLifecycle(DEFAULT_WELCOME_OFFER_SETTINGS, isPreview);
          }
        }
      }
    }

    init();

    return () => {
      isCancelled = true;
      if (delayTimerRef.current) {
        clearInterval(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    };
  }, []);

  // ── 2. Offer Lifecycle: Delay Trigger or Resume Existing Countdown
  const startOfferLifecycle = (currentSettings: WelcomeOfferSettingsData, isPreview: boolean) => {
    if (!currentSettings.enabled && !isPreview) {
      setIsHydrated(true);
      return;
    }

    // ── SYSTEM 2: DIRECT AUTOMATIC DISCOUNT (NO FLOATING POPUP) ─────────
    if (currentSettings.offerType === 'DIRECT_DISCOUNT') {
      const used = getStorageItem('used', isPreview, currentSettings.offerMode);
      if (used === 'true' && currentSettings.offerMode === 'FIRST_VISIT_ONLY') {
        setIsOfferActive(false);
        setIsModalOpen(false);
        setRemainingSeconds(0);
        setIsHydrated(true);
        return;
      }
      // Guarantee zero floating pop-up window, instant automatic discount on all products
      setIsModalOpen(false);
      setIsOfferActive(true);
      setRemainingSeconds(86400);
      setIsHydrated(true);
      return;
    }

    // ── SYSTEM 1: FLOATING WINDOW POPUP (DELAY TRIGGERED) ───────────────
    const isEveryVisit = currentSettings.offerMode === 'EVERY_VISIT';
    const durationMs = (currentSettings.durationMinutes || 30) * 60 * 1000;

    // In EVERY_VISIT mode (when not in admin preview):
    // Check if the persistent offer timestamp has expired while away
    if (isEveryVisit && !isPreview && typeof window !== 'undefined') {
      const activeStartTs = localStorage.getItem(LS_EVO_START_TS);
      if (activeStartTs) {
        const startTs = parseInt(activeStartTs, 10);
        const elapsed = Date.now() - startTs;
        if (elapsed >= durationMs) {
          clearEvoOfferState();
        }
      }
    }

    const used = getStorageItem('used', isPreview, currentSettings.offerMode);
    if (used === 'true') {
      // Offer already redeemed for this window (or permanently in FIRST_VISIT_ONLY)
      setIsHydrated(true);
      return;
    }

    const shown = getStorageItem('shown', isPreview, currentSettings.offerMode);
    const startTsStr = getStorageItem('startTs', isPreview, currentSettings.offerMode);
    const dismissed = getStorageItem('dismissed', isPreview, currentSettings.offerMode);

    if (shown === 'true' && startTsStr) {
      // Offer was already unlocked previously
      const startTs = parseInt(startTsStr, 10);
      const elapsed = Date.now() - startTs;

      if (elapsed < durationMs) {
        // Still within active offer duration window: resume from exact wall-clock remaining time!
        const secsLeft = Math.ceil((durationMs - elapsed) / 1000);
        setRemainingSeconds(secsLeft);
        setIsOfferActive(true);
        // If modal was dismissed in this session, keep it dismissed; otherwise keep open
        setIsModalOpen(dismissed !== 'true');
      } else {
        // Offer window expired
        setIsOfferActive(false);
        setRemainingSeconds(0);
        setIsModalOpen(false);
        if (isEveryVisit && !isPreview) {
          clearEvoOfferState();
        }
      }
      setIsHydrated(true);
      return;
    }

    // ── Fresh Visit: Start or Continue Continuous Delay Trigger ──
    setIsHydrated(true);
    const targetDelayMs = Math.max(0, (currentSettings.delaySeconds ?? 5) * 1000);

    // If delay is 0s, trigger immediately
    if (targetDelayMs === 0) {
      activateOffer(currentSettings, isPreview);
      return;
    }

    // Read accumulated session time (preserved across page navigations in same tab)
    let accumulatedMs = 0;
    try {
      const savedMs = sessionStorage.getItem(SS_ACTIVE_MS);
      if (savedMs) {
        accumulatedMs = parseInt(savedMs, 10) || 0;
      }
    } catch {}

    // Check if target delay was already reached during previous page transition
    if (accumulatedMs >= targetDelayMs) {
      activateOffer(currentSettings, isPreview);
      return;
    }

    // Start continuous tracking ticker (ticks every 250ms)
    let lastTick = Date.now();

    const handleVisibilityChange = () => {
      // Reset last tick on tab focus so background time isn't counted
      lastTick = Date.now();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    delayTimerRef.current = setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      // Only accumulate time if page is actively visible
      const isVisible = typeof document !== 'undefined' ? document.visibilityState === 'visible' : true;
      if (isVisible) {
        accumulatedMs += delta;
        try {
          sessionStorage.setItem(SS_ACTIVE_MS, String(accumulatedMs));
        } catch {}

        if (accumulatedMs >= targetDelayMs) {
          if (delayTimerRef.current) {
            clearInterval(delayTimerRef.current);
            delayTimerRef.current = null;
          }
          if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
          }
          try {
            sessionStorage.removeItem(SS_ACTIVE_MS);
          } catch {}
          activateOffer(currentSettings, isPreview);
        }
      }
    }, 250);
  };

  // ── 3. Activate Offer & Start Countdown ──────────────────────────
  const activateOffer = (currentSettings: WelcomeOfferSettingsData, isPreview: boolean) => {
    const now = Date.now();
    const durationSeconds = (currentSettings.durationMinutes || 30) * 60;

    // Both modal pops up AND discount becomes active immediately
    setIsModalOpen(true);
    setIsOfferActive(true);
    setRemainingSeconds(durationSeconds);

    // Record that offer has now been shown/unlocked
    setStorageItem('shown', 'true', isPreview, currentSettings.offerMode);
    setStorageItem('startTs', String(now), isPreview, currentSettings.offerMode);
  };

  // ── 4. Active Countdown Ticker (Wall-Clock Synchronized) ──────────
  useEffect(() => {
    if (settings.offerType === 'DIRECT_DISCOUNT') {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      return;
    }

    if (!isOfferActive || remainingSeconds <= 0) {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      return;
    }

    // Re-synchronize exact wall-clock seconds on window focus / tab visibility
    const syncWithWallClock = () => {
      const startTsStr = getStorageItem('startTs', isPreviewMode, settings.offerMode);
      if (!startTsStr) return;
      const startTs = parseInt(startTsStr, 10);
      const elapsed = Date.now() - startTs;
      const durationMs = (settings.durationMinutes || 30) * 60 * 1000;

      if (elapsed >= durationMs) {
        setIsOfferActive(false);
        setRemainingSeconds(0);
        setIsModalOpen(false);
        if (settings.offerMode === 'EVERY_VISIT' && !isPreviewMode) {
          clearEvoOfferState();
        }
      } else {
        const secsLeft = Math.ceil((durationMs - elapsed) / 1000);
        setRemainingSeconds(secsLeft);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncWithWallClock);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', syncWithWallClock);
    }

    countdownIntervalRef.current = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsOfferActive(false);
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          if (settings.offerMode === 'EVERY_VISIT' && !isPreviewMode) {
            clearEvoOfferState();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncWithWallClock);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', syncWithWallClock);
      }
    };
  }, [isOfferActive, remainingSeconds, isPreviewMode, settings.offerMode, settings.durationMinutes, getStorageItem]);

  // ── 5. Dismiss Modal (Offer & discount remain active) ────────────
  const dismissModal = useCallback(() => {
    setIsModalOpen(false);
    setStorageItem('dismissed', 'true', isPreviewMode, settings.offerMode);
  }, [isPreviewMode, settings.offerMode, setStorageItem]);

  // ── 6. Calculate Flat Discount Amount ────────────────────────────
  const calculateDiscount = useCallback(
    (itemsOrSubtotal: DiscountCalculableItem[] | number): number => {
      const isDirectMode = settings.offerType === 'DIRECT_DISCOUNT';
      if (!isOfferActive || (!isDirectMode && remainingSeconds <= 0)) return 0;
      const pct = Math.max(0, Number(settings.discountPercent ?? 0));
      if (pct <= 0) return 0;

      if (Array.isArray(itemsOrSubtotal)) {
        let cartSubtotal = 0;
        let totalDiscount = 0;

        for (const item of itemsOrSubtotal) {
          const price = Number(item.product.price) || 0;
          const originalPrice =
            item.product.originalPrice && item.product.originalPrice > price
              ? Number(item.product.originalPrice)
              : price;
          const qty = Number(item.quantity) || 1;
          cartSubtotal += price * qty;

          // Target price at flat X% discount from originalPrice
          const targetPrice = Math.round(originalPrice * (1 - pct / 100));

          // If current selling price is higher than targetPrice, discount down to flat X%
          if (price > targetPrice) {
            totalDiscount += (price - targetPrice) * qty;
          }
          // Exception: If current price <= targetPrice (product already has >= X% discount),
          // keep it as is (additional discount = 0).
        }

        totalDiscount = Math.round(totalDiscount);

        if (settings.minOrderAmount && cartSubtotal < settings.minOrderAmount) {
          return 0;
        }

        return settings.maxDiscountAmount && settings.maxDiscountAmount > 0
          ? Math.min(totalDiscount, settings.maxDiscountAmount)
          : totalDiscount;
      }

      // Fallback for number subtotal
      const subtotal = Number(itemsOrSubtotal) || 0;
      if (settings.minOrderAmount && subtotal < settings.minOrderAmount) return 0;
      const raw = Math.round((subtotal * pct) / 100);
      return settings.maxDiscountAmount && settings.maxDiscountAmount > 0
        ? Math.min(raw, settings.maxDiscountAmount)
        : raw;
    },
    [isOfferActive, remainingSeconds, settings.offerType, settings.discountPercent, settings.minOrderAmount, settings.maxDiscountAmount]
  );

  // ── 6b. Calculate Discount from Compare Price ────────────────────
  const calculateCompareDiscount = useCallback(
    (items: DiscountCalculableItem[]): { compareSubtotal: number; discountAmount: number; payableSubtotal: number } => {
      const sellingSubtotal = Math.round(
        (items || []).reduce(
          (sum, item) => sum + (Number(item.product.price) || 0) * (Number(item.quantity) || 1),
          0
        )
      );

      const isDirectMode = settings.offerType === 'DIRECT_DISCOUNT';
      if (!isOfferActive || (!isDirectMode && remainingSeconds <= 0)) {
        return {
          compareSubtotal: sellingSubtotal,
          discountAmount: 0,
          payableSubtotal: sellingSubtotal,
        };
      }

      if (settings.minOrderAmount && sellingSubtotal < settings.minOrderAmount) {
        return {
          compareSubtotal: sellingSubtotal,
          discountAmount: 0,
          payableSubtotal: sellingSubtotal,
        };
      }

      const pct = Math.max(0, Number(settings.discountPercent ?? 0));
      let compareSubtotal = 0;
      let totalDiscount = 0;

      for (const item of items || []) {
        const price = Number(item.product.price) || 0;
        const cp = getItemComparePrice(item);
        const qty = Number(item.quantity) || 1;
        compareSubtotal += cp * qty;

        if (pct > 0) {
          const targetPrice = Math.round(cp * (1 - pct / 100));
          const effectiveTargetPrice = Math.min(price, targetPrice);

          if (cp > effectiveTargetPrice) {
            totalDiscount += (cp - effectiveTargetPrice) * qty;
          }
        } else if (cp > price) {
          totalDiscount += (cp - price) * qty;
        }
      }

      compareSubtotal = Math.round(compareSubtotal);
      totalDiscount = Math.round(totalDiscount);
      const storeDiscount = Math.max(0, compareSubtotal - sellingSubtotal);

      let finalDiscount = totalDiscount;
      if (pct > 0 && settings.maxDiscountAmount && settings.maxDiscountAmount > 0) {
        // Never cap below existing store-level product discounts
        finalDiscount = Math.max(storeDiscount, Math.min(totalDiscount, settings.maxDiscountAmount));
      } else if (pct <= 0) {
        finalDiscount = storeDiscount;
      }

      const payableSubtotal = Math.max(0, Math.round(compareSubtotal - finalDiscount));

      return {
        compareSubtotal,
        discountAmount: finalDiscount,
        payableSubtotal,
      };
    },
    [isOfferActive, remainingSeconds, settings.offerType, settings.discountPercent, settings.minOrderAmount, settings.maxDiscountAmount]
  );

  // ── 6c. Check Free Delivery Eligibility ──────────────────────────
  const isFreeDeliveryEligible = useCallback(
    (sellingSubtotal: number): boolean => {
      const isDirectMode = settings.offerType === 'DIRECT_DISCOUNT';
      if (!isOfferActive || (!isDirectMode && remainingSeconds <= 0)) return false;
      if (!settings.freeDelivery) return false;
      if (settings.minOrderAmount && sellingSubtotal < settings.minOrderAmount) return false;
      return true;
    },
    [isOfferActive, remainingSeconds, settings.offerType, settings.freeDelivery, settings.minOrderAmount]
  );

  // ── 7. Mark Offer as Used (After successful checkout) ────────────
  const markUsed = useCallback(() => {
    if (settings.offerMode === 'FIRST_VISIT_ONLY') {
      setIsOfferActive(false);
      setRemainingSeconds(0);
      setIsModalOpen(false);
      setStorageItem('used', 'true', isPreviewMode, settings.offerMode);
    } else if (settings.offerType !== 'DIRECT_DISCOUNT') {
      setIsOfferActive(false);
      setRemainingSeconds(0);
      setIsModalOpen(false);
      setStorageItem('used', 'true', isPreviewMode, settings.offerMode);
    }
  }, [isPreviewMode, settings.offerMode, settings.offerType, setStorageItem]);

  // ── 8. Reset Preview Mode Helper (For Admin testing) ─────────────
  const resetPreviewOffer = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(SS_PREVIEW_SHOWN);
        sessionStorage.removeItem(SS_PREVIEW_START_TS);
        sessionStorage.removeItem(SS_PREVIEW_DISMISSED);
        sessionStorage.removeItem(SS_PREVIEW_USED);
        sessionStorage.removeItem(SS_ACTIVE_MS);
      } catch {}
    }
    setIsModalOpen(false);
    setIsOfferActive(false);
    setRemainingSeconds(0);
    startOfferLifecycle(settings, true);
  }, [settings]);

  return (
    <NewVisitorOfferContext.Provider
      value={{
        isModalOpen: isHydrated ? isModalOpen : false,
        isOfferActive: isHydrated ? isOfferActive : false,
        remainingSeconds: isHydrated ? remainingSeconds : 0,
        discountPercent: Math.max(0, Number(settings.discountPercent ?? 0)),
        freeDelivery: Boolean(settings.freeDelivery),
        isFreeDeliveryEligible,
        offerMode: settings.offerMode,
        offerType: settings.offerType,
        discountReason: settings.discountReason || 'Special Storewide Offer',
        settings,
        isPreviewMode,
        dismissModal,
        calculateDiscount,
        calculateCompareDiscount,
        markUsed,
        resetPreviewOffer,
      }}
    >
      {children}
    </NewVisitorOfferContext.Provider>
  );
}

export function useNewVisitorOffer() {
  const context = useContext(NewVisitorOfferContext);
  if (!context) {
    throw new Error('useNewVisitorOffer must be used within a NewVisitorOfferProvider');
  }
  return context;
}
