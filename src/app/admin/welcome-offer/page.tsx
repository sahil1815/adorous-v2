'use client';

import React, { useState, useEffect } from 'react';
import {
  Tag,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  RefreshCw,
  Clock,
  Gift,
  X,
  Percent,
  Timer,
  ShoppingBag,
  ExternalLink,
  ShieldCheck,
  Sliders,
  Type,
  FileCode2,
  DollarSign,
  Users,
  Repeat,
  Zap,
  Sparkles,
  Layers,
  Truck,
} from 'lucide-react';
import {
  getWelcomeOfferSettings,
  updateWelcomeOfferSettings,
} from '@/app/actions/welcomeOfferActions';
import {
  WelcomeOfferSettingsData,
  DEFAULT_WELCOME_OFFER_SETTINGS,
} from '@/data/newVisitorOffer';

export default function AdminWelcomeOfferPage() {
  const [settings, setSettings] = useState<WelcomeOfferSettingsData>(DEFAULT_WELCOME_OFFER_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form fields
  const [enabled, setEnabled] = useState(true);
  const [offerMode, setOfferMode] = useState<WelcomeOfferSettingsData['offerMode']>('EVERY_VISIT');
  const [offerType, setOfferType] = useState<WelcomeOfferSettingsData['offerType']>('FLOATING_POPUP');
  const [discountReason, setDiscountReason] = useState<string>('Special Storewide Offer');
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [freeDelivery, setFreeDelivery] = useState<boolean>(false);
  const [delaySeconds, setDelaySeconds] = useState<number>(5);
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [maxDiscountAmount, setMaxDiscountAmount] = useState<number | null>(500);
  const [minOrderAmount, setMinOrderAmount] = useState<number | null>(0);

  const [welcomeTitle, setWelcomeTitle] = useState('');
  const [welcomeSubtext, setWelcomeSubtext] = useState('');
  const [ctaButtonText, setCtaButtonText] = useState('');
  const [skipButtonText, setSkipButtonText] = useState('');
  const [timerLabel, setTimerLabel] = useState('');
  const [badgeText, setBadgeText] = useState('');

  // Live preview tab selector: 'AUTO' matches offerType, or admin can toggle manually
  const [previewTab, setPreviewTab] = useState<'AUTO' | 'POPUP' | 'CART'>('AUTO');

  // Load from DB on mount
  useEffect(() => {
    async function load() {
      try {
        setIsLoading(true);

        // 1. Try REST API endpoint first
        let data: any = null;
        try {
          const apiRes = await fetch('/api/admin/welcome-offer', { cache: 'no-store' });
          if (apiRes.ok) {
            const json = await apiRes.json();
            if (json.success && json.settings) {
              data = json.settings;
            }
          }
        } catch (apiErr) {
          console.warn('API /api/admin/welcome-offer GET failed, falling back:', apiErr);
        }

        // 2. Fallback to Server Action if API route didn't return data
        if (!data) {
          data = await getWelcomeOfferSettings();
        }

        setSettings(data);
        setEnabled(data.enabled);
        setOfferMode(data.offerMode || 'EVERY_VISIT');
        setOfferType(data.offerType || 'FLOATING_POPUP');
        setDiscountReason(data.discountReason || DEFAULT_WELCOME_OFFER_SETTINGS.discountReason);
        setDiscountPercent(data.discountPercent ?? DEFAULT_WELCOME_OFFER_SETTINGS.discountPercent);
        setFreeDelivery(Boolean(data.freeDelivery));
        setDelaySeconds(data.delaySeconds);
        setDurationMinutes(data.durationMinutes);
        setMaxDiscountAmount(data.maxDiscountAmount);
        setMinOrderAmount(data.minOrderAmount);
        setWelcomeTitle(data.welcomeTitle);
        setWelcomeSubtext(data.welcomeSubtext);
        setCtaButtonText(data.ctaButtonText);
        setSkipButtonText(data.skipButtonText);
        setTimerLabel(data.timerLabel);
        setBadgeText(data.badgeText);
      } catch (err) {
        console.error('Failed to load welcome offer settings:', err);
        setErrorMessage('Failed to load settings from server. Using fallback defaults.');
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  const handleResetToDefaults = () => {
    setEnabled(DEFAULT_WELCOME_OFFER_SETTINGS.enabled);
    setOfferMode(DEFAULT_WELCOME_OFFER_SETTINGS.offerMode);
    setOfferType(DEFAULT_WELCOME_OFFER_SETTINGS.offerType);
    setDiscountReason(DEFAULT_WELCOME_OFFER_SETTINGS.discountReason);
    setDiscountPercent(DEFAULT_WELCOME_OFFER_SETTINGS.discountPercent);
    setFreeDelivery(DEFAULT_WELCOME_OFFER_SETTINGS.freeDelivery);
    setDelaySeconds(DEFAULT_WELCOME_OFFER_SETTINGS.delaySeconds);
    setDurationMinutes(DEFAULT_WELCOME_OFFER_SETTINGS.durationMinutes);
    setMaxDiscountAmount(DEFAULT_WELCOME_OFFER_SETTINGS.maxDiscountAmount);
    setMinOrderAmount(DEFAULT_WELCOME_OFFER_SETTINGS.minOrderAmount);
    setWelcomeTitle(DEFAULT_WELCOME_OFFER_SETTINGS.welcomeTitle);
    setWelcomeSubtext(DEFAULT_WELCOME_OFFER_SETTINGS.welcomeSubtext);
    setCtaButtonText(DEFAULT_WELCOME_OFFER_SETTINGS.ctaButtonText);
    setSkipButtonText(DEFAULT_WELCOME_OFFER_SETTINGS.skipButtonText);
    setTimerLabel(DEFAULT_WELCOME_OFFER_SETTINGS.timerLabel);
    setBadgeText(DEFAULT_WELCOME_OFFER_SETTINGS.badgeText);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!freeDelivery && (discountPercent <= 0 || discountPercent > 100)) {
      setErrorMessage('Discount percentage must be between 1% and 100% (or enable Free Delivery).');
      return;
    }

    if (freeDelivery && (discountPercent < 0 || discountPercent > 100)) {
      setErrorMessage('Discount percentage must be between 0% and 100%.');
      return;
    }

    if (delaySeconds < 0) {
      setErrorMessage('Delay seconds cannot be negative.');
      return;
    }

    if (durationMinutes < 1) {
      setErrorMessage('Offer duration must be at least 1 minute.');
      return;
    }

    if (offerType === 'DIRECT_DISCOUNT' && !discountReason.trim()) {
      setErrorMessage('Discount reason cannot be empty for Direct Discount mode.');
      return;
    }

    if (offerType === 'FLOATING_POPUP' && !welcomeTitle.trim()) {
      setErrorMessage('Modal title cannot be empty.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        enabled,
        offerMode,
        offerType,
        discountReason: discountReason.trim() || 'Special Storewide Offer',
        discountPercent: Number(discountPercent),
        freeDelivery: Boolean(freeDelivery),
        delaySeconds: Number(delaySeconds),
        durationMinutes: Number(durationMinutes),
        maxDiscountAmount: maxDiscountAmount !== null && maxDiscountAmount !== undefined ? Number(maxDiscountAmount) : null,
        minOrderAmount: minOrderAmount !== null && minOrderAmount !== undefined ? Number(minOrderAmount) : null,
        welcomeTitle: welcomeTitle.trim() || DEFAULT_WELCOME_OFFER_SETTINGS.welcomeTitle,
        welcomeSubtext: welcomeSubtext.trim() || DEFAULT_WELCOME_OFFER_SETTINGS.welcomeSubtext,
        ctaButtonText: ctaButtonText.trim() || DEFAULT_WELCOME_OFFER_SETTINGS.ctaButtonText,
        skipButtonText: skipButtonText.trim() || DEFAULT_WELCOME_OFFER_SETTINGS.skipButtonText,
        timerLabel: timerLabel.trim() || DEFAULT_WELCOME_OFFER_SETTINGS.timerLabel,
        badgeText: badgeText.trim() || DEFAULT_WELCOME_OFFER_SETTINGS.badgeText,
      };

      // 1. Try REST API endpoint first (avoids RSC Flight stream re-render errors)
      let res: any = null;
      try {
        const apiRes = await fetch('/api/admin/welcome-offer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (apiRes.ok) {
          res = await apiRes.json();
        }
      } catch (apiErr) {
        console.warn('API /api/admin/welcome-offer POST failed, falling back:', apiErr);
      }

      // 2. Server Action fallback
      if (!res) {
        res = await updateWelcomeOfferSettings(payload);
      }

      if (res.success && res.settings) {
        setSettings(res.settings);
        setSuccessMessage('Welcome offer configuration saved successfully!');
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        setErrorMessage(res.error || 'Failed to save settings.');
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'An unexpected error occurred while saving.');
    } finally {
      setIsSaving(false);
    }
  };

  // Launch test mode URL
  const launchPreview = (path: string = '/') => {
    const url = `${path}${path.includes('?') ? '&' : '?'}adorous_preview_nvo=1`;
    window.open(url, '_blank');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-gold border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs uppercase tracking-widest text-gold font-medium">
            Loading Offer Settings...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-full gold-gradient-bg flex items-center justify-center text-ink shadow-sm">
              <Gift className="w-4 h-4" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Welcome & Visitor Offer
            </h1>
            <span className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
              offerType === 'DIRECT_DISCOUNT'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
            }`}>
              {offerType === 'DIRECT_DISCOUNT' ? 'System: Direct Storewide Discount (No Popup)' : 'System: Floating Popup Window'}
            </span>
            <span className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
              offerMode === 'EVERY_VISIT'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-gold/15 text-gold border-gold/30'
            }`}>
              {offerMode === 'EVERY_VISIT' ? 'Audience: Every Visit' : 'Audience: First Visit Only'}
            </span>
            {freeDelivery && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border bg-emerald-500/15 text-emerald-300 border-emerald-500/40">
                <Truck className="w-3 h-3" />
                {discountPercent > 0 ? `${discountPercent}% Off + Free Delivery` : 'Reward: Free Delivery Only'}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            Configure automated visitor discount popups, continuous delay trigger, audience frequency, live modal copy, and simulate tests on the live store without polluting visitor history.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => launchPreview('/')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xs bg-[#1C1C1C] border border-gold/40 text-gold-light hover:text-gold hover:border-gold hover:bg-[#252525] transition-all text-xs font-semibold uppercase tracking-wider shadow-sm"
            title="Preview offer popup as a simulated visitor in a new tab"
          >
            <Eye className="w-3.5 h-3.5 text-gold" />
            <span>Preview Offer</span>
            <ExternalLink className="w-3 h-3 opacity-60" />
          </button>

          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xs gold-gradient-bg text-ink font-semibold text-xs uppercase tracking-wider hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-gold/10"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Settings</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="p-4 rounded-xs bg-emerald-950/40 border border-emerald-500/40 flex items-center gap-3 text-emerald-300 text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xs bg-rose-950/40 border border-rose-500/40 flex items-center gap-3 text-rose-300 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Grid: Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Form Column (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSave} className="space-y-6">
            {/* Card 1: Master Status & Rules */}
            <div className="bg-[#141414] border border-white/10 rounded-xs p-6 space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-white/5">
                <div className="flex items-center gap-2.5">
                  <Sliders className="w-4 h-4 text-gold" />
                  <h2 className="text-sm font-semibold text-paper uppercase tracking-wider">
                    Offer Activation & Timing Rules
                  </h2>
                </div>

                {/* Enable/Disable Toggle */}
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-[#252525] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-gold"></div>
                  <span className={`ml-3 text-xs font-semibold ${enabled ? 'text-gold-light' : 'text-paper/40'}`}>
                    {enabled ? 'Active / Enabled' : 'Disabled'}
                  </span>
                </label>
              </div>

              {/* Delivery System: Floating Window Popup vs Direct Automatic Discount */}
              <div className="p-4 rounded-xs bg-[#191919] border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-gold" />
                    <span className="text-xs font-semibold text-paper uppercase tracking-wider">
                      Offer Delivery System
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    offerType === 'DIRECT_DISCOUNT'
                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                  }`}>
                    {offerType === 'DIRECT_DISCOUNT' ? 'Direct Discount · No Pop-up' : 'Floating Popup · Delay Trigger'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* System 1: Floating Popup */}
                  <button
                    type="button"
                    onClick={() => setOfferType('FLOATING_POPUP')}
                    className={`text-left rounded-xs p-3.5 border transition-all relative ${
                      offerType === 'FLOATING_POPUP'
                        ? 'bg-indigo-950/25 border-indigo-500/70 shadow-sm shadow-indigo-950/30'
                        : 'bg-[#141414] border-white/10 hover:border-white/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                          offerType === 'FLOATING_POPUP'
                            ? 'border-indigo-400 bg-indigo-500'
                            : 'border-white/30 bg-transparent'
                        }`}>
                          {offerType === 'FLOATING_POPUP' && (
                            <div className="w-1.5 h-1.5 rounded-full bg-black" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-paper">
                          Floating Window Popup
                        </span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-indigo-400 px-1.5 py-0.2 rounded bg-indigo-500/10 border border-indigo-500/30">
                        Delay Triggered
                      </span>
                    </div>
                    <p className="text-[11px] text-paper/70 mt-2 pl-6 leading-relaxed">
                      Interactive floating popup modal appears after continuous site delay. Visitors receive floating countdown pill and timed exclusive offer.
                    </p>
                  </button>

                  {/* System 2: Direct Discount (No Popup) */}
                  <button
                    type="button"
                    onClick={() => setOfferType('DIRECT_DISCOUNT')}
                    className={`text-left rounded-xs p-3.5 border transition-all relative ${
                      offerType === 'DIRECT_DISCOUNT'
                        ? 'bg-amber-950/25 border-amber-500/70 shadow-sm shadow-amber-950/30'
                        : 'bg-[#141414] border-white/10 hover:border-white/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                          offerType === 'DIRECT_DISCOUNT'
                            ? 'border-amber-400 bg-amber-500'
                            : 'border-white/30 bg-transparent'
                        }`}>
                          {offerType === 'DIRECT_DISCOUNT' && (
                            <div className="w-1.5 h-1.5 rounded-full bg-black" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-paper">
                          Direct Automatic Discount
                        </span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-amber-400 px-1.5 py-0.2 rounded bg-amber-500/10 border border-amber-500/30">
                        No Pop-up Message
                      </span>
                    </div>
                    <p className="text-[11px] text-paper/70 mt-2 pl-6 leading-relaxed">
                      Floating popup window is stopped. Offer percentage is automatically given to all products immediately. Discount reason is shown at the cart page.
                    </p>
                  </button>
                </div>
              </div>

              {/* Reward Perks: Discount Only vs Discount + Free Delivery */}
              <div className="p-4 rounded-xs bg-[#191919] border border-white/5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-gold" />
                    <span className="text-xs font-semibold text-paper uppercase tracking-wider">
                      Offer Reward Benefits (Free Delivery)
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    freeDelivery
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-white/5 text-paper/60 border-white/10'
                  }`}>
                    {freeDelivery
                      ? (discountPercent > 0 ? `${discountPercent}% Off + Free Delivery` : 'Free Delivery Only')
                      : `${discountPercent}% Discount Only`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Perk Option 1: Discount Only */}
                  <button
                    type="button"
                    onClick={() => {
                      setFreeDelivery(false);
                      if (discountPercent <= 0) setDiscountPercent(10);
                    }}
                    className={`text-left rounded-xs p-3.5 border transition-all relative ${
                      !freeDelivery
                        ? 'bg-amber-950/20 border-gold/70 shadow-sm shadow-gold/15'
                        : 'bg-[#141414] border-white/10 hover:border-white/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                          !freeDelivery
                            ? 'border-gold bg-gold'
                            : 'border-white/30 bg-transparent'
                        }`}>
                          {!freeDelivery && (
                            <div className="w-1.5 h-1.5 rounded-full bg-black" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-paper">
                          Percentage Discount Only
                        </span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-paper/60 px-1.5 py-0.2 rounded bg-white/5 border border-white/10 shrink-0">
                        Standard Shipping
                      </span>
                    </div>
                    <p className="text-[11px] text-paper/70 mt-2 pl-6 leading-relaxed">
                      Offers your configured X% discount only. Regular shipping rates apply (৳80 Dhaka / ৳130 Outside, free over ৳2,000).
                    </p>
                  </button>

                  {/* Perk Option 2: Include Free Delivery */}
                  <button
                    type="button"
                    onClick={() => setFreeDelivery(true)}
                    className={`text-left rounded-xs p-3.5 border transition-all relative ${
                      freeDelivery
                        ? 'bg-emerald-950/30 border-emerald-500/70 shadow-sm shadow-emerald-950/30'
                        : 'bg-[#141414] border-white/10 hover:border-white/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                          freeDelivery
                            ? 'border-emerald-400 bg-emerald-500'
                            : 'border-white/30 bg-transparent'
                        }`}>
                          {freeDelivery && (
                            <div className="w-1.5 h-1.5 rounded-full bg-black" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-paper">
                          Include Free Delivery
                        </span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-emerald-300 px-1.5 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/40 shrink-0">
                        ৳0 Nationwide
                      </span>
                    </div>
                    <p className="text-[11px] text-paper/70 mt-2 pl-6 leading-relaxed">
                      Gives complimentary Free Delivery alongside your X% discount (or set Discount % to 0 for Free Delivery only). Works in both Floating Popup & Direct Automatic modes.
                    </p>
                  </button>
                </div>

                {/* Live Active Reward Strip */}
                <div className={`px-3 py-2 rounded-xs border text-[11px] flex items-center justify-between gap-2 ${
                  freeDelivery
                    ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200'
                    : 'bg-[#141414] border-white/10 text-paper/70'
                }`}>
                  <span className="flex items-center gap-1.5">
                    <Sparkles className={`w-3.5 h-3.5 shrink-0 ${freeDelivery ? 'text-emerald-400' : 'text-gold'}`} />
                    <span>
                      Active Customer Reward:{' '}
                      <strong className="text-paper">
                        {discountPercent > 0 && freeDelivery
                          ? `${discountPercent}% Off + Free Delivery`
                          : freeDelivery
                            ? 'Free Delivery Only (৳0 Shipping)'
                            : `${discountPercent}% Off`}
                      </strong>
                    </span>
                  </span>
                  <span className="text-[10px] font-mono opacity-80 shrink-0">
                    {offerType === 'DIRECT_DISCOUNT' ? 'Direct Auto' : 'Floating Popup'}
                  </span>
                </div>
              </div>

              {/* Discount Reason & Cart Display Label */}
              <div className={`p-4 rounded-xs border transition-all ${
                offerType === 'DIRECT_DISCOUNT'
                  ? 'bg-amber-950/20 border-amber-500/40 shadow-sm shadow-amber-950/20'
                  : 'bg-[#191919] border-white/5'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-gold" />
                    <label className="text-xs font-semibold text-paper uppercase tracking-wider">
                      Discount Reason (Shown at Product Cart Page)
                    </label>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.2 rounded-full border ${
                    offerType === 'DIRECT_DISCOUNT'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-white/5 text-paper/50 border-white/10'
                  }`}>
                    Cart & Checkout Reason
                  </span>
                </div>
                <p className="text-[11px] text-paper/60 mb-2.5 leading-relaxed">
                  The discount reason displayed to customers in the Cart Drawer and Checkout page where the discount is showing (e.g. &ldquo;Special Storewide Offer 20% Off: -৳500&rdquo;).
                </p>
                <div className="relative">
                  <input
                    type="text"
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                    placeholder="e.g. Special Storewide Offer, Flash Sale, Eid Special"
                    className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors font-sans"
                    required
                  />
                </div>
              </div>

              {/* Target Audience & Recurrence Frequency */}
              <div className="p-4 rounded-xs bg-[#191919] border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-gold" />
                    <span className="text-xs font-semibold text-paper uppercase tracking-wider">
                      Audience & Offer Recurrence
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    offerMode === 'EVERY_VISIT'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-gold/10 text-gold-light border-gold/30'
                  }`}>
                    {offerMode === 'EVERY_VISIT' ? 'All Visitors · Every Visit' : 'New Visitors · One-Time Only'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Mode Option 1: Every Visit */}
                  <button
                    type="button"
                    onClick={() => setOfferMode('EVERY_VISIT')}
                    className={`text-left rounded-xs p-3.5 border transition-all relative ${
                      offerMode === 'EVERY_VISIT'
                        ? 'bg-emerald-950/25 border-emerald-500/70 shadow-sm shadow-emerald-950/30'
                        : 'bg-[#141414] border-white/10 hover:border-white/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                          offerMode === 'EVERY_VISIT'
                            ? 'border-emerald-400 bg-emerald-500'
                            : 'border-white/30 bg-transparent'
                        }`}>
                          {offerMode === 'EVERY_VISIT' && (
                            <div className="w-1.5 h-1.5 rounded-full bg-black" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-paper">
                          Every Visit (Recurring)
                        </span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-emerald-400 px-1.5 py-0.2 rounded bg-emerald-500/10 border border-emerald-500/30">
                        Active
                      </span>
                    </div>
                    <p className="text-[11px] text-paper/70 mt-2 pl-6 leading-relaxed">
                      Every user gets the offer every time they visit the website. New and returning customers always receive the popup and discount countdown.
                    </p>
                  </button>

                  {/* Mode Option 2: First Visit Only */}
                  <button
                    type="button"
                    onClick={() => setOfferMode('FIRST_VISIT_ONLY')}
                    className={`text-left rounded-xs p-3.5 border transition-all relative ${
                      offerMode === 'FIRST_VISIT_ONLY'
                        ? 'bg-amber-950/25 border-gold/70 shadow-sm shadow-gold/20'
                        : 'bg-[#141414] border-white/10 hover:border-white/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                          offerMode === 'FIRST_VISIT_ONLY'
                            ? 'border-gold bg-gold'
                            : 'border-white/30 bg-transparent'
                        }`}>
                          {offerMode === 'FIRST_VISIT_ONLY' && (
                            <div className="w-1.5 h-1.5 rounded-full bg-black" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-paper">
                          First Visit Only (One-Time)
                        </span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-paper/50 px-1.5 py-0.2 rounded bg-white/5 border border-white/10">
                        Strict 1-Time
                      </span>
                    </div>
                    <p className="text-[11px] text-paper/70 mt-2 pl-6 leading-relaxed">
                      Strictly one-time per unique visitor. Returning visitors or previous customers will never see the offer again after closing or using it.
                    </p>
                  </button>
                </div>
              </div>

              {/* Number Inputs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Discount Percentage */}
                <div>
                  <label className="block text-xs font-medium text-paper/80 mb-1.5">
                    Discount Percentage (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="1"
                      min={freeDelivery ? 0 : 1}
                      max="100"
                      value={discountPercent}
                      onChange={(e) => {
                        const val = Math.round(Number(e.target.value));
                        setDiscountPercent(Number.isNaN(val) ? 0 : Math.max(0, Math.min(100, val)));
                      }}
                      className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors pr-8 font-mono"
                      required
                    />
                    <Percent className="w-3.5 h-3.5 text-paper/40 absolute right-3 top-3 pointer-events-none" />
                  </div>
                  <p className="text-[11px] text-paper/50 mt-1">
                    {freeDelivery
                      ? 'Set 1–100% to combine with Free Delivery, or 0% for Free Delivery only'
                      : 'Default: 10% off'}
                  </p>
                </div>

                {/* Delay Trigger (Seconds) */}
                <div>
                  <label className="block text-xs font-medium text-paper/80 mb-1.5 flex items-center gap-1.5">
                    <span>Continuous Delay Trigger</span>
                    <span className="text-[10px] text-gold font-mono px-1.5 py-0.2 bg-gold/10 border border-gold/30 rounded-xs">
                      Continuous
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="300"
                      value={delaySeconds}
                      onChange={(e) => setDelaySeconds(Number(e.target.value))}
                      className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors pr-10 font-mono"
                      required
                    />
                    <span className="text-xs text-paper/40 absolute right-3 top-3 pointer-events-none">
                      sec
                    </span>
                  </div>
                  <p className="text-[11px] text-paper/50 mt-1">
                    {offerType === 'DIRECT_DISCOUNT'
                      ? '⚡ Bypassed in Direct Discount mode (applies immediately on first visit)'
                      : 'Continuous seconds on site before popup & discount trigger (default: 5)'}
                  </p>
                </div>

                {/* Offer Duration (Minutes) */}
                <div>
                  <label className="block text-xs font-medium text-paper/80 mb-1.5">
                    Offer Duration (Minutes)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors pr-12 font-mono"
                      required
                    />
                    <span className="text-xs text-paper/40 absolute right-3 top-3 pointer-events-none">
                      min
                    </span>
                  </div>
                  <p className="text-[11px] text-paper/50 mt-1">
                    {offerType === 'DIRECT_DISCOUNT'
                      ? '⚡ In Direct Discount mode, discount remains active storewide while enabled'
                      : 'Countdown active window after popup is unlocked (default: 30)'}
                  </p>
                </div>

                {/* Max Discount Cap */}
                <div>
                  <label className="block text-xs font-medium text-paper/80 mb-1.5">
                    Max Discount Cap (৳)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={maxDiscountAmount ?? ''}
                      onChange={(e) =>
                        setMaxDiscountAmount(e.target.value === '' ? null : Math.round(Number(e.target.value)))
                      }
                      placeholder="e.g. 500 (blank for no cap)"
                      className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors pr-8 font-mono"
                    />
                    <span className="text-xs text-paper/40 absolute right-3 top-3 pointer-events-none">
                      ৳
                    </span>
                  </div>
                  <p className="text-[11px] text-paper/50 mt-1">Caps maximum deduction (default: 500)</p>
                </div>

                {/* Minimum Order Amount */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-paper/80 mb-1.5">
                    Minimum Order Subtotal (৳)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={minOrderAmount ?? ''}
                      onChange={(e) =>
                        setMinOrderAmount(e.target.value === '' ? null : Math.round(Number(e.target.value)))
                      }
                      placeholder="0 (no minimum required)"
                      className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors pr-8 font-mono"
                    />
                    <span className="text-xs text-paper/40 absolute right-3 top-3 pointer-events-none">
                      ৳
                    </span>
                  </div>
                  <p className="text-[11px] text-paper/50 mt-1">
                    {freeDelivery
                      ? 'Minimum cart subtotal required for both discount & free delivery (0 = applies to any order)'
                      : 'Minimum cart subtotal required to apply the discount (0 = applies to any order)'}
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Modal Copy & Text Fields */}
            <div className="bg-[#141414] border border-white/10 rounded-xs p-6 space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-white/5">
                <div className="flex items-center gap-2.5">
                  <Type className="w-4 h-4 text-gold" />
                  <h2 className="text-sm font-semibold text-paper uppercase tracking-wider">
                    Popup Content & Text Copy
                  </h2>
                </div>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  offerType === 'DIRECT_DISCOUNT'
                    ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                    : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                }`}>
                  {offerType === 'DIRECT_DISCOUNT' ? 'Preserved for Popup Mode' : 'Live on Storefront'}
                </span>
              </div>

              {offerType === 'DIRECT_DISCOUNT' && (
                <div className="p-3 bg-[#191919] border border-amber-500/20 rounded-xs flex items-center gap-2 text-xs text-amber-200/80">
                  <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Direct Automatic Discount mode is active (no floating popup). These text fields are safely preserved and will be used whenever you switch back to Floating Window Popup mode.
                  </span>
                </div>
              )}

              {/* Badge Text */}
              <div>
                <label className="block text-xs font-medium text-paper/80 mb-1.5">
                  Top Pill Badge Text
                </label>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  placeholder="Exclusive First Visit Offer"
                  className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors"
                />
              </div>

              {/* Modal Heading */}
              <div>
                <label className="block text-xs font-medium text-paper/80 mb-1.5">
                  Popup Headline
                </label>
                <input
                  type="text"
                  value={welcomeTitle}
                  onChange={(e) => setWelcomeTitle(e.target.value)}
                  placeholder="Welcome to Adorous Fashion ✨"
                  className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors"
                  required
                />
              </div>

              {/* Modal Subtext */}
              <div>
                <label className="block text-xs font-medium text-paper/80 mb-1.5">
                  Popup Message / Subtext
                </label>
                <textarea
                  rows={3}
                  value={welcomeSubtext}
                  onChange={(e) => setWelcomeSubtext(e.target.value)}
                  placeholder="As a special welcome, enjoy an exclusive 10% off..."
                  className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors resize-none leading-relaxed"
                  required
                />
              </div>

              {/* Buttons Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* CTA Button Text */}
                <div>
                  <label className="block text-xs font-medium text-paper/80 mb-1.5">
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={ctaButtonText}
                    onChange={(e) => setCtaButtonText(e.target.value)}
                    placeholder="Start Shopping Now"
                    className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors"
                    required
                  />
                </div>

                {/* Skip Button Text */}
                <div>
                  <label className="block text-xs font-medium text-paper/80 mb-1.5">
                    Dismiss Link Label
                  </label>
                  <input
                    type="text"
                    value={skipButtonText}
                    onChange={(e) => setSkipButtonText(e.target.value)}
                    placeholder="No thanks, continue browsing"
                    className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors"
                    required
                  />
                </div>
              </div>

              {/* Countdown Floating Pill Label */}
              <div>
                <label className="block text-xs font-medium text-paper/80 mb-1.5">
                  Floating Countdown Pill Label
                </label>
                <input
                  type="text"
                  value={timerLabel}
                  onChange={(e) => setTimerLabel(e.target.value)}
                  placeholder="New Visitor Offer"
                  className="w-full bg-[#1C1C1C] border border-white/15 rounded-xs px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-gold transition-colors"
                  required
                />
                <p className="text-[11px] text-paper/50 mt-1">
                  Shown in the floating badge after popup is displayed (e.g. &ldquo;10% off · New Visitor Offer&rdquo;)
                </p>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleResetToDefaults}
                className="text-xs text-paper/50 hover:text-gold transition-colors underline underline-offset-4"
              >
                Reset Form to Factory Defaults
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center gap-2 px-6 py-3 rounded-xs gold-gradient-bg text-ink font-semibold text-xs uppercase tracking-wider hover:opacity-90 active:scale-[0.98] transition-all shadow-md shadow-gold/10 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Configuration</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Test & Simulation Card */}
          <div className="bg-[#141414] border border-gold/30 rounded-xs p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-white/5">
              <Eye className="w-4 h-4 text-gold" />
              <h2 className="text-sm font-semibold text-gold-light uppercase tracking-wider">
                Admin Simulation & Live Test Mode
              </h2>
            </div>

            <p className="text-xs text-paper/70 leading-relaxed">
              Use these test launcher buttons to open the storefront as an <strong>isolated preview visitor</strong> in a new tab. In <em>Every Visit</em> mode, real visitors receive the popup and discount on every visit, while in <em>First Visit</em> mode only first-time visitors receive it.
            </p>

            <ul className="text-xs text-paper/60 space-y-1.5 list-disc list-inside">
              <li>Honors the configured mode: <strong>{offerMode === 'EVERY_VISIT' ? 'Every Visit (Recurring for all)' : 'First Visit Only'}</strong>.</li>
              <li>Runs the continuous {delaySeconds}-second countdown naturally.</li>
              <li>
                Calculates and applies{' '}
                {discountPercent > 0 && freeDelivery
                  ? `the ${discountPercent}% discount + Free Delivery`
                  : freeDelivery
                    ? 'Free Delivery (৳0 shipping)'
                    : `the ${discountPercent}% discount`}{' '}
                live in Cart and Checkout.
              </li>
              <li><strong>Zero permanent pollution</strong>: isolated in session storage without affecting analytics or saved visitor history.</li>
            </ul>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => launchPreview('/')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xs gold-gradient-bg text-ink font-semibold text-xs uppercase tracking-wider hover:opacity-90 transition-all shadow-sm"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Test Storefront Home</span>
                <ExternalLink className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => launchPreview('/checkout')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xs bg-[#1F1F1F] border border-white/20 text-paper hover:text-gold hover:border-gold transition-colors text-xs font-semibold uppercase tracking-wider shadow-sm"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-gold" />
                <span>Test Direct on Checkout</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Live Preview Column (5 cols) */}
        <div className="lg:col-span-5 sticky top-24 space-y-6">
          <div className="bg-[#141414] border border-white/10 rounded-xs p-6 space-y-5">
            {/* Live Preview Header with Dual Tabs */}
            <div className="flex items-center justify-between pb-3 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-gold" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-paper">
                  Live Visual Preview
                </h3>
              </div>
              <div className="flex items-center gap-1 bg-[#1A1A1A] p-0.5 rounded border border-white/10">
                <button
                  type="button"
                  onClick={() => setPreviewTab('CART')}
                  className={`px-2.5 py-1 text-[10px] uppercase font-semibold rounded transition-all ${
                    (previewTab === 'CART' || (previewTab === 'AUTO' && offerType === 'DIRECT_DISCOUNT'))
                      ? 'gold-gradient-bg text-ink shadow-sm'
                      : 'text-paper/60 hover:text-paper'
                  }`}
                >
                  Cart Preview
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('POPUP')}
                  className={`px-2.5 py-1 text-[10px] uppercase font-semibold rounded transition-all ${
                    (previewTab === 'POPUP' || (previewTab === 'AUTO' && offerType === 'FLOATING_POPUP'))
                      ? 'gold-gradient-bg text-ink shadow-sm'
                      : 'text-paper/60 hover:text-paper'
                  }`}
                >
                  Popup Preview
                </button>
              </div>
            </div>

            {/* PREVIEW VIEW 1: PRODUCT CART DRAWER PREVIEW */}
            {(previewTab === 'CART' || (previewTab === 'AUTO' && offerType === 'DIRECT_DISCOUNT')) ? (() => {
              const sampleItemPrice = 1500;
              const rawSampleDiscount = discountPercent > 0 ? Math.round(sampleItemPrice * (discountPercent / 100)) : 0;
              const sampleDiscount = maxDiscountAmount && maxDiscountAmount > 0
                ? Math.min(rawSampleDiscount, maxDiscountAmount)
                : rawSampleDiscount;
              const samplePayable = Math.max(0, sampleItemPrice - sampleDiscount);
              const previewOfferLabel = (discountReason || 'Special Storewide Offer').trim();

              return (
              <div className="space-y-4">
                <div className="relative w-full max-w-sm mx-auto overflow-hidden rounded-xl shadow-2xl bg-[#1C1C1C] border border-gold/30">
                  {/* Cart Header */}
                  <div className="px-4 py-3 bg-[#171717] border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-gold" />
                      <span className="text-xs font-bold text-paper uppercase tracking-wider">
                        Cart Drawer (1 Item)
                      </span>
                    </div>
                    <span className="text-[9px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      {offerType === 'DIRECT_DISCOUNT' ? 'No Pop-up · Automatic' : 'Popup Offer Active'}
                    </span>
                  </div>

                  {/* Free Shipping Progress Strip inside Cart Preview */}
                  {freeDelivery && (
                    <div className="px-4 py-2 bg-emerald-950/35 border-b border-emerald-500/25 space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                          <Truck className="w-3 h-3 shrink-0" />
                          <span>Free Delivery Unlocked · {previewOfferLabel}</span>
                        </span>
                        <span className="font-mono text-emerald-300">100%</span>
                      </div>
                      <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full w-full bg-emerald-400" />
                      </div>
                    </div>
                  )}

                  {/* Sample Cart Item */}
                  <div className="p-4 border-b border-white/5 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-14 h-14 rounded-xs bg-[#252525] border border-white/10 flex items-center justify-center shrink-0">
                        <Gift className="w-6 h-6 text-gold/40" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-semibold text-paper truncate">
                          Royal Filigree Churi Set
                        </h4>
                        <p className="text-[10px] text-paper/50">Colour: Antique Gold · Qty: 1</p>
                        <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                          <span className="text-xs font-bold text-paper tabular-nums">
                            ৳{samplePayable.toLocaleString('en-BD')}
                          </span>
                          {discountPercent > 0 && sampleDiscount > 0 && (
                            <>
                              <span className="text-[10px] text-paper/40 line-through tabular-nums">
                                ৳{sampleItemPrice.toLocaleString('en-BD')}
                              </span>
                              <span className="text-[9px] font-bold text-amber-400 bg-amber-950/40 px-1 py-0.2 rounded border border-amber-500/30">
                                {discountPercent}% OFF
                              </span>
                            </>
                          )}
                          {freeDelivery && (
                            <span className="text-[9px] font-bold text-emerald-300 bg-emerald-950/50 px-1 py-0.2 rounded border border-emerald-500/30">
                              FREE DELIVERY
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cart Drawer Footer & Discount / Free Delivery Rows */}
                  <div className="p-4 bg-[#141414] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-paper/60 font-medium">Estimated Subtotal</span>
                      <span className={`font-semibold tabular-nums ${discountPercent > 0 && sampleDiscount > 0 ? 'text-paper/50 line-through' : 'text-paper'}`}>
                        ৳{sampleItemPrice.toLocaleString('en-BD')}
                      </span>
                    </div>

                    {/* Highlighted Discount Reason Row */}
                    {discountPercent > 0 && sampleDiscount > 0 && (
                      <div className="p-2.5 rounded-xs bg-amber-950/25 border border-amber-500/40 space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold min-w-0">
                            <Gift className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span className="truncate">{previewOfferLabel} {discountPercent}% Off</span>
                          </span>
                          <span className="font-bold text-xs text-emerald-400 tabular-nums shrink-0">
                            -৳{sampleDiscount.toLocaleString('en-BD')}
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-300/70 pl-5">
                          {offerType === 'DIRECT_DISCOUNT'
                            ? 'Applied automatically on all products'
                            : 'Unlocked via visitor welcome offer'}
                        </p>
                      </div>
                    )}

                    {/* Highlighted Free Delivery Row */}
                    {freeDelivery && (
                      <div className="p-2.5 rounded-xs bg-emerald-950/25 border border-emerald-500/40 space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold min-w-0">
                            <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="truncate">{previewOfferLabel} · Free Delivery</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-paper/40 line-through tabular-nums">৳80</span>
                            <span className="font-bold text-[10px] text-emerald-300 uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30">
                              FREE
                            </span>
                          </span>
                        </div>
                        <p className="text-[10px] text-emerald-300/75 pl-5">
                          {offerType === 'DIRECT_DISCOUNT'
                            ? 'Complimentary nationwide shipping applied automatically'
                            : 'Complimentary nationwide shipping unlocked with offer'}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-paper font-semibold">You Pay</span>
                      <span className="font-bold text-base text-gold tabular-nums">
                        ৳{samplePayable.toLocaleString('en-BD')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-paper/60 pt-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Cash on Delivery (COD) · Zero advance required</span>
                    </div>

                    <div className="w-full py-2.5 rounded-xs gold-gradient-bg text-ink font-semibold text-xs text-center uppercase tracking-wider mt-2 cursor-default">
                      Proceed to Checkout
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-paper/50 text-center">
                  Live preview of how your offer{freeDelivery ? ' & Free Delivery' : ''} appears in the Cart Drawer & Checkout.
                </p>
              </div>
              );
            })() : (
              /* PREVIEW VIEW 2: POPUP CARD PREVIEW MOCKUP */
              <div className="space-y-4">
                <div className="relative w-full max-w-sm mx-auto overflow-hidden rounded-2xl shadow-2xl bg-ink border border-gold/30">
                  {/* Inner modal content */}
                  <div className="relative">
                    {/* Close button mockup */}
                    <div className="absolute top-3 right-3 z-10 w-7 h-7 flex items-center justify-center rounded-full bg-ink-soft/80 text-gold/60">
                      <X className="w-3.5 h-3.5" />
                    </div>

                    {/* Decorative header */}
                    <div className="relative h-24 overflow-hidden flex items-center justify-center bg-gradient-to-b from-gold/15 to-transparent">
                      <div className="w-12 h-12 rounded-full gold-gradient-bg flex items-center justify-center shadow-lg">
                        <Gift className="w-6 h-6 text-ink" />
                      </div>
                    </div>

                    {/* Content */}
                    <div className="px-5 pb-6 pt-2 text-center space-y-3">
                      {/* Badge */}
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gold/10 border border-gold/20">
                        <Tag className="w-3 h-3 text-gold" />
                        <span className="text-[10px] font-medium tracking-wider uppercase text-gold-light">
                          {badgeText || 'Exclusive First Visit Offer'}
                        </span>
                      </div>

                      {/* Title */}
                      <h4 className="text-xl font-bold text-gold-light leading-tight tracking-tight">
                        {welcomeTitle || 'Welcome to Adorous Fashion'}
                      </h4>

                      {/* Subtext */}
                      <p className="text-xs text-gold-light/70 leading-relaxed max-w-xs mx-auto font-sans line-clamp-3">
                        {welcomeSubtext || 'Enjoy an exclusive discount on your first order.'}
                      </p>

                      {/* Reward display */}
                      <div className="py-1">
                        {discountPercent > 0 ? (
                          <>
                            <div className="inline-flex items-baseline gap-1">
                              <span className="text-4xl font-extrabold gold-gradient-text tabular-nums tracking-tight">
                                {discountPercent}%
                              </span>
                              <span className="text-sm text-gold/80 font-sans font-medium uppercase tracking-wider">
                                off
                              </span>
                            </div>
                            {freeDelivery && (
                              <div className="mt-2 flex items-center justify-center">
                                <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-sans font-semibold uppercase tracking-wider">
                                  <Truck className="w-3 h-3 text-emerald-300 shrink-0" />
                                  <span>+ Free Delivery Included</span>
                                </span>
                              </div>
                            )}
                          </>
                        ) : freeDelivery ? (
                          <div className="space-y-1">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <Truck className="w-5 h-5 text-gold shrink-0" />
                              <span className="text-2xl font-extrabold gold-gradient-text uppercase tracking-tight">
                                Free Delivery
                              </span>
                            </div>
                            <p className="text-[10px] text-emerald-300/90 font-sans font-medium uppercase tracking-wider">
                              Complimentary Nationwide Delivery
                            </p>
                          </div>
                        ) : null}
                        <p className="text-[10px] text-gold/50 mt-1.5 font-sans flex items-center justify-center gap-1">
                          <Clock className="w-3 h-3" />
                          Valid for {durationMinutes} minutes after you close this popup
                        </p>
                      </div>

                      {/* CTA Button */}
                      <div className="w-full py-3 px-4 rounded-xl font-sans font-semibold text-xs tracking-wider uppercase gold-gradient-bg text-ink shadow-md shadow-gold/20 text-center cursor-default">
                        {ctaButtonText || 'Start Shopping Now'}
                      </div>

                      {/* Skip Link */}
                      <div className="text-[11px] text-gold/40 hover:text-gold/60 underline underline-offset-2 cursor-default">
                        {skipButtonText || 'No thanks, continue browsing'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Floating Pill Preview */}
                <div className="pt-4 border-t border-white/5 space-y-3">
                  <span className="text-[11px] font-medium text-paper/60 uppercase tracking-wider block">
                    Floating Countdown Pill (Sticky top-right)
                  </span>

                  <div className="flex items-center justify-center py-2">
                    <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-ink shadow-xl border border-gold/30">
                      <div className="w-5 h-5 rounded-full gold-gradient-bg flex items-center justify-center shrink-0">
                        {discountPercent <= 0 && freeDelivery ? (
                          <Truck className="w-2.5 h-2.5 text-ink" />
                        ) : (
                          <Tag className="w-2.5 h-2.5 text-ink" />
                        )}
                      </div>
                      <div className="flex flex-col leading-none text-left">
                        <span className="text-[9px] uppercase tracking-wider text-gold/75 font-sans font-medium">
                          {discountPercent > 0 && freeDelivery ? (
                            <span>
                              {discountPercent}% off <span className="text-emerald-300 font-semibold">+ Free Delivery</span>
                            </span>
                          ) : discountPercent > 0 ? (
                            <span>{discountPercent}% off · {timerLabel || 'New Visitor Offer'}</span>
                          ) : (
                            <span className="text-emerald-300 font-semibold">
                              Free Delivery · {timerLabel || 'New Visitor Offer'}
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1 mt-0.5">
                          <Clock className="w-2.5 h-2.5 text-gold-light" />
                          <span className="text-xs font-mono font-bold tracking-wide text-gold-light">
                            {String(durationMinutes).padStart(2, '0')}:00
                          </span>
                          {discountPercent > 0 && freeDelivery && timerLabel && (
                            <span className="text-[8px] uppercase tracking-wider text-gold/50 font-sans truncate max-w-[100px]">
                              · {timerLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Status Summary */}
            <div className="p-3.5 rounded-xs bg-[#1C1C1C] border border-white/5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Offer Status:</span>
                <span className={`font-semibold ${enabled ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {enabled ? 'Active / On' : 'Disabled / Off'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Delivery System:</span>
                <span className={`font-semibold ${offerType === 'DIRECT_DISCOUNT' ? 'text-amber-400' : 'text-indigo-400'}`}>
                  {offerType === 'DIRECT_DISCOUNT' ? 'Direct Discount (No Popup)' : 'Floating Popup Window'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Offer Reward:</span>
                <span className="font-semibold text-gold-light">
                  {discountPercent > 0 && freeDelivery
                    ? `${discountPercent}% Off + Free Delivery`
                    : freeDelivery
                      ? 'Free Delivery Only'
                      : `${discountPercent}% Off`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Free Delivery Perk:</span>
                <span className={`font-semibold ${freeDelivery ? 'text-emerald-400' : 'text-paper/50'}`}>
                  {freeDelivery ? 'Enabled (৳0 Nationwide)' : 'Off (Standard Rates)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Discount Reason:</span>
                <span className="font-semibold text-paper truncate max-w-[180px]">
                  {discountReason || 'Special Storewide Offer'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Audience Mode:</span>
                <span className={`font-semibold ${offerMode === 'EVERY_VISIT' ? 'text-emerald-400' : 'text-gold-light'}`}>
                  {offerMode === 'EVERY_VISIT' ? 'Every Visit (All Visitors)' : 'First Visit Only'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Continuous Delay:</span>
                <span className="font-mono text-paper">
                  {offerType === 'DIRECT_DISCOUNT' ? 'Bypassed (Immediate)' : `${delaySeconds} seconds`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Active Duration:</span>
                <span className="font-mono text-paper">
                  {offerType === 'DIRECT_DISCOUNT' ? 'Persistent Storewide' : `${durationMinutes} minutes`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Discount Cap:</span>
                <span className="font-mono text-paper">
                  {maxDiscountAmount ? `৳${maxDiscountAmount}` : 'No cap'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-paper/50">Min Order:</span>
                <span className="font-mono text-paper">
                  {minOrderAmount ? `৳${minOrderAmount}` : 'None'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
