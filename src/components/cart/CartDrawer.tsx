'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useCart } from '@/context/CartContext';
import { useNewVisitorOffer, getItemComparePrice } from '@/context/NewVisitorOfferContext';
import { formatPrice } from '@/lib/formatPrice';
import { isColorwayOutOfStock } from '@/lib/productStock';
import { canUseNextImage } from '@/lib/imageOptimization';
import CartItemNoteEditor from '@/components/cart/CartItemNoteEditor';
import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight, MessageCircle, Truck, ShieldCheck, ChevronDown, Sparkles, Gift, AlertCircle } from 'lucide-react';

export default function CartDrawer() {
  const {
    items,
    isOpen,
    closeCart,
    addItem,
    removeItem,
    updateQuantity,
    updateItemColor,
    updateItemNote,
    hasOutOfStockItems,
    totalItems,
    subtotal,
    freeShippingThreshold,
    remainingForFreeShipping,
  } = useCart();
  const { isOfferActive, discountPercent, freeDelivery, isFreeDeliveryEligible, calculateCompareDiscount, settings } = useNewVisitorOffer();
  const { compareSubtotal, discountAmount: nvoDiscount, payableSubtotal: nvoPayable } = calculateCompareDiscount(items);
  const nvoFreeDeliveryActive = isFreeDeliveryEligible(subtotal);
  const showNvoPercentDiscount = isOfferActive && discountPercent > 0 && nvoDiscount > 0;
  const offerLabel = settings?.discountReason?.trim() || settings?.timerLabel?.trim() || 'Special Storewide Offer';

  if (!isOpen) return null;

  // WhatsApp order text generation
  const generateWhatsAppOrderUrl = () => {
    let text = `Hello Adorous Fashion, I would like to place a Cash on Delivery order for:\n\n`;
    items.forEach((item, index) => {
      text += `${index + 1}. ${item.product.name}\n   Colour: ${item.selectedColor.name}\n`;
      if (item.selectedSet) {
        text += `   Set: ${item.selectedSet}\n`;
      }
      if (item.selectedSize) {
        text += `   Size: ${item.selectedSize}\n`;
      }
      if (item.customNote) {
        text += `   Note: "${item.customNote}"\n`;
      }
      text += `   Qty: ${item.quantity} × ৳${formatPrice(item.product.price)} = ৳${formatPrice(item.product.price * item.quantity)}\n\n`;
    });
    text += `Subtotal: ৳${formatPrice(showNvoPercentDiscount ? nvoPayable : subtotal)}\n`;
    if (showNvoPercentDiscount) {
      text += `Offer Applied: ${offerLabel} (${discountPercent}% Off: -৳${formatPrice(nvoDiscount)})\n`;
    }
    if (nvoFreeDeliveryActive) {
      text += `Delivery: Free (${offerLabel})\n`;
    } else if (remainingForFreeShipping === 0) {
      text += `Delivery: Free (Order > ৳2,000)\n`;
    } else {
      text += `Delivery: Dhaka ৳80 / Outside Dhaka ৳130\n`;
    }
    text += `\nPlease confirm my order.`;
    return `https://wa.me/8801577731381?text=${encodeURIComponent(text)}`;
  };

  const offerMinForFreeShip =
    isOfferActive && freeDelivery && settings?.minOrderAmount && settings.minOrderAmount > 0 && settings.minOrderAmount < freeShippingThreshold
      ? settings.minOrderAmount
      : null;
  const effectiveFreeShipThreshold = offerMinForFreeShip ?? freeShippingThreshold;
  const effectiveRemainingForFreeShip = nvoFreeDeliveryActive || remainingForFreeShipping === 0
    ? 0
    : Math.max(0, effectiveFreeShipThreshold - subtotal);
  const progressPercent = effectiveRemainingForFreeShip === 0
    ? 100
    : Math.min(100, Math.round((subtotal / effectiveFreeShipThreshold) * 100));

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-sand/60 backdrop-blur-sm transition-opacity duration-300"
        onClick={closeCart}
      />

      {/* Drawer Panel */}
      <div className="fixed inset-y-0 right-0 max-w-md w-full bg-paper shadow-2xl flex flex-col z-50 border-l border-line">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 bg-sand text-ink flex items-center justify-between border-b border-gold/30">
          <div className="flex items-center space-x-2.5">
            <ShoppingBag className="w-5 h-5 text-gold" />
            <span className="font-serif text-lg tracking-wider uppercase text-gold-deep font-semibold">
              Your Bag ({totalItems})
            </span>
          </div>
          <button
            onClick={closeCart}
            className="p-1.5 text-ink/70 hover:text-gold transition-colors"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Progress Indicator */}
        <div className="bg-sand/70 p-3.5 border-b border-line text-xs">
          <div className="flex items-center justify-between font-medium text-ink mb-1.5 gap-2">
            <span className="flex items-center gap-1.5">
              <Truck className={`w-4 h-4 shrink-0 ${effectiveRemainingForFreeShip === 0 ? 'text-success' : 'text-gold-deep'}`} />
              {nvoFreeDeliveryActive ? (
                <span className="text-success font-semibold">
                  Free Delivery Unlocked · {offerLabel}
                </span>
              ) : effectiveRemainingForFreeShip > 0 ? (
                <span>
                  Add <strong className="text-gold-deep tabular-nums">৳{formatPrice(effectiveRemainingForFreeShip)}</strong> more for <strong className="text-gold-deep">FREE Delivery</strong>
                </span>
              ) : (
                <span className="text-success font-semibold">
                  Congratulations! You unlocked Free Delivery across Bangladesh.
                </span>
              )}
            </span>
            <span className="text-text-muted tabular-nums shrink-0">{progressPercent}%</span>
          </div>
          <div className="w-full bg-line h-1.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                effectiveRemainingForFreeShip === 0 ? 'bg-success' : 'bg-gold'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 divide-y divide-line">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12">
              <div className="w-16 h-16 rounded-full bg-sand flex items-center justify-center text-text-muted">
                <ShoppingBag className="w-8 h-8 text-gold" />
              </div>
              <div>
                <h4 className="font-serif text-lg font-medium text-ink">Your bag is empty</h4>
                <p className="text-xs text-text-muted mt-1 max-w-xs">
                  Discover our curated jewelry sets, churi bangles, and boutique bags.
                </p>
              </div>
              <button
                onClick={closeCart}
                className="inline-flex items-center px-6 py-2.5 bg-gold hover:bg-gold-deep text-ink text-xs uppercase tracking-wider font-semibold rounded-[2px]  transition-colors"
              >
                Continue Browsing
              </button>
            </div>
          ) : (
            items.map((item) => {
              const isItemOos = isColorwayOutOfStock(item.product, item.selectedColor);
              return (
              <div
                key={`${item.product.id}-${item.selectedColor.id}-${item.selectedSize || ''}-${item.selectedSet || ''}-${item.customNote || ''}`}
                className={`py-4 first:pt-0 last:pb-0 flex space-x-4 ${isItemOos ? 'bg-red-50/30 p-2 rounded border border-red-200/60' : ''}`}
              >
                {/* Thumbnail */}
                <div className="relative w-20 h-24 bg-stone shrink-0 border border-line overflow-hidden">
                  {(() => {
                    const itemImg = item.selectedColor?.image || item.product?.featuredImage || '/images/hero/hero-still-life.jpg';
                    return !canUseNextImage(itemImg) ? (
                      <img
                        src={itemImg}
                        alt={item.product?.name || 'Product'}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <Image
                        src={itemImg}
                        alt={item.product?.name || 'Product'}
                        fill
                        sizes="80px"
                        className="object-cover object-center"
                      />
                    );
                  })()}
                </div>

                {/* Details */}
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="min-w-0 pr-1">
                        <h5 className="font-medium text-sm text-ink line-clamp-1">
                          {item.product.name}
                        </h5>
                        {isItemOos && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider bg-red-100 text-red-700 border border-red-200 rounded-xs">
                            SOLD OUT
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => removeItem(item.product.id, item.selectedColor.id, item.selectedSize, item.customNote, item.selectedSet)}
                        className="text-text-muted hover:text-danger p-1 transition-colors shrink-0"
                        title="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Color & Size Info */}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
                      {item.product.colorways && item.product.colorways.length > 1 ? (
                        <div className="relative inline-flex items-center">
                          <label htmlFor={`color-select-${item.product.id}-${item.selectedColor.id}`} className="sr-only">
                            Change color
                          </label>
                          <div className="flex items-center gap-1 bg-sand/60 px-1.5 py-0.5 rounded border border-line/60 hover:border-gold/60 transition-colors">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: item.selectedColor.hex }}
                            />
                            <select
                              id={`color-select-${item.product.id}-${item.selectedColor.id}`}
                              value={item.selectedColor.id}
                              onChange={(e) => {
                                const newC = item.product.colorways.find((c) => c.id === e.target.value);
                                if (newC) {
                                  updateItemColor(item.product.id, item.selectedColor.id, newC, item.selectedSize, item.customNote, item.selectedSet);
                                }
                              }}
                              className="bg-transparent text-[11px] font-medium text-ink pr-3 py-0 appearance-none cursor-pointer focus:outline-none"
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
                        <span className="flex items-center space-x-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: item.selectedColor.hex }}
                          />
                          <span>{item.selectedColor.name}</span>
                        </span>
                      )}

                      {item.selectedSet && (
                        <>
                          <span>•</span>
                          <span className="font-semibold text-gold-deep bg-sand/60 px-1 py-0.2 rounded border border-line/60">
                            Set: {item.selectedSet}
                          </span>
                        </>
                      )}

                      {item.selectedSize && (
                        <>
                          <span>•</span>
                          <span>Size: {item.selectedSize}</span>
                        </>
                      )}

                      {/* Quick "+ Add another color" action if there are other colors */}
                      {!isItemOos && (() => {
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
                            className="text-[10px] text-gold-ink hover:text-gold-deep font-semibold underline ml-auto flex items-center gap-0.5"
                            title={`Add ${otherColors[0].name} to bag`}
                          >
                            <span>+ Add {otherColors[0].name}</span>
                          </button>
                        );
                      })()}
                    </div>

                    {isItemOos && (
                      <p className="text-[10px] text-red-600 font-medium mt-1">
                        Sold out. Please remove to proceed.
                      </p>
                    )}

                    {/* Customer Custom Instructions / Order Note (Add or Edit right inside Cart) */}
                    <CartItemNoteEditor
                      item={item}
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
                  </div>

                  {/* Quantity & Price */}
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center border border-line rounded-[2px] bg-sand/40">
                      <button
                        onClick={() => updateQuantity(item.product.id, item.selectedColor.id, item.quantity - 1, item.selectedSize, item.customNote, item.selectedSet)}
                        className="p-1 text-ink hover:bg-sand transition-colors"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2 text-xs font-semibold tabular-nums text-ink">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.product.id, item.selectedColor.id, item.quantity + 1, item.selectedSize, item.customNote, item.selectedSet)}
                        disabled={isItemOos}
                        className="p-1 text-ink hover:bg-sand transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="text-sm font-semibold text-ink tabular-nums text-right">
                      {isOfferActive && discountPercent > 0 ? (() => {
                        const cp = getItemComparePrice(item);
                        const targetPrice = Math.round(cp * (1 - discountPercent / 100));
                        const effectivePrice = Math.min(Number(item.product.price) || targetPrice, targetPrice);
                        const hasDiscount = cp > effectivePrice;
                        return (
                          <div className="flex flex-col items-end">
                            <span>৳{formatPrice(effectivePrice * item.quantity)}</span>
                            {hasDiscount && (
                              <span className="text-[11px] text-text-muted line-through font-normal">
                                ৳{formatPrice(cp * item.quantity)}
                              </span>
                            )}
                          </div>
                        );
                      })() : (
                        <span>৳{formatPrice(item.product.price * item.quantity)}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
            })
          )}
        </div>

        {/* Drawer Footer / Checkout */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 bg-sand/80 border-t border-line space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-muted font-medium">Estimated Subtotal</span>
              <span className={`font-semibold text-lg tabular-nums ${showNvoPercentDiscount ? 'text-text-muted line-through text-base' : 'text-ink'}`}>
                ৳{formatPrice(showNvoPercentDiscount ? compareSubtotal : subtotal)}
              </span>
            </div>

            {showNvoPercentDiscount && (
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-1.5 text-amber-800">
                  <Gift className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span className="font-semibold text-xs tracking-tight">
                    {offerLabel} {discountPercent}% Off
                  </span>
                </span>
                <span className="font-semibold text-sm text-success tabular-nums">
                  -৳{formatPrice(nvoDiscount)}
                </span>
              </div>
            )}

            {nvoFreeDeliveryActive && (
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <Truck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-semibold text-xs tracking-tight">
                    {offerLabel} · Free Delivery
                  </span>
                </span>
                <span className="font-bold text-[11px] text-emerald-700 uppercase tracking-wider px-1.5 py-0.5 bg-emerald-50 border border-emerald-200/80 rounded-xs">
                  FREE
                </span>
              </div>
            )}

            {settings?.offerType === 'DIRECT_DISCOUNT' && (showNvoPercentDiscount || nvoFreeDeliveryActive) && (
              <div className="text-[11px] text-amber-800/80 -mt-1 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-600 inline-block"></span>
                <span>
                  {showNvoPercentDiscount && nvoFreeDeliveryActive
                    ? 'Applied automatically on all products · Free nationwide delivery'
                    : nvoFreeDeliveryActive
                      ? 'Free nationwide delivery applied automatically'
                      : 'Applied automatically on all products'}
                </span>
              </div>
            )}

            {showNvoPercentDiscount && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink font-semibold">You Pay</span>
                <span className="font-bold text-lg text-ink tabular-nums">
                  ৳{formatPrice(nvoPayable)}
                </span>
              </div>
            )}

            <p className="text-[11px] text-text-muted flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" />
              <span>Cash on Delivery (COD) · Zero advance payment required</span>
            </p>

            {hasOutOfStockItems && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xs flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Your bag contains SOLD OUT items. Please remove them to proceed.</span>
              </div>
            )}

            <div className="space-y-2 pt-1">
              {hasOutOfStockItems ? (
                <button
                  type="button"
                  disabled
                  className="w-full flex items-center justify-center space-x-2 py-3 bg-stone-200 text-stone-500 font-semibold text-xs tracking-wider uppercase rounded-[2px] cursor-not-allowed shadow-none"
                >
                  <span>Cannot Checkout (Items SOLD OUT)</span>
                </button>
              ) : (
                <Link
                  href="/checkout"
                  onClick={closeCart}
                  className="w-full flex items-center justify-center space-x-2 py-3 bg-gold hover:bg-gold-light text-ink font-semibold text-xs tracking-wider uppercase rounded-[2px] transition-colors shadow-sm"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}

              {!hasOutOfStockItems && (
                <a
                  href={generateWhatsAppOrderUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center space-x-2 py-2.5 bg-gold hover:bg-gold-deep text-ink  border border-gold/40 text-xs tracking-wider uppercase font-medium rounded-[2px] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-whatsapp" />
                  <span>Instant Order via WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
