'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Star, CheckCircle2, AlertCircle, ShieldCheck, Loader2 } from 'lucide-react';
import { submitVerifiedReview, ReviewInviteItem } from '@/app/actions/reviewActions';

interface VerifiedReviewFormProps {
  token: string;
  orderNumber: string;
  defaultName: string;
  items: ReviewInviteItem[];
}

interface ItemFormState {
  customerName: string;
  rating: number;
  comment: string;
  submitting: boolean;
  submitted: boolean;
  error: string | null;
}

export default function VerifiedReviewForm({
  token,
  orderNumber,
  defaultName,
  items,
}: VerifiedReviewFormProps) {
  const [itemStates, setItemStates] = useState<Record<string, ItemFormState>>(() => {
    const initial: Record<string, ItemFormState> = {};
    items.forEach((item) => {
      initial[item.orderItemId] = {
        customerName: defaultName,
        rating: item.existingRating || 5,
        comment: '',
        submitting: false,
        submitted: item.alreadyReviewed,
        error: null,
      };
    });
    return initial;
  });

  const updateItemState = (orderItemId: string, patch: Partial<ItemFormState>) => {
    setItemStates((prev) => ({
      ...prev,
      [orderItemId]: { ...prev[orderItemId], ...patch },
    }));
  };

  const handleSubmitItem = async (e: React.FormEvent, item: ReviewInviteItem) => {
    e.preventDefault();
    const state = itemStates[item.orderItemId];
    if (!state || state.submitting || state.submitted) return;

    updateItemState(item.orderItemId, { submitting: true, error: null });

    const res = await submitVerifiedReview({
      token,
      orderItemId: item.orderItemId,
      customerName: state.customerName,
      rating: state.rating,
      comment: state.comment,
    });

    if (res.success) {
      updateItemState(item.orderItemId, { submitting: false, submitted: true, error: null });
    } else {
      updateItemState(item.orderItemId, {
        submitting: false,
        error: res.error || 'Could not submit review.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 bg-sand/40 border border-line rounded-xs text-xs text-ink/85 flex items-start gap-3">
        <ShieldCheck className="w-4 h-4 text-gold-deep shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-semibold text-ink">Verified Delivered Order: {orderNumber}</p>
          <p className="text-text-muted">
            All genuine reviews — whether 1 star or 5 stars — are published after a quick check for spam or abusive language. We never filter reviews by rating.
          </p>
        </div>
      </div>

      <div className="space-y-5">
        {items.map((item) => {
          const state = itemStates[item.orderItemId];
          const isUnavailable = !item.productId;

          return (
            <div
              key={item.orderItemId}
              className="bg-paper border border-line p-5 sm:p-6 rounded-xs space-y-4"
            >
              <div className="flex items-center gap-4 border-b border-line pb-4">
                <div className="w-16 h-16 bg-stone border border-line overflow-hidden shrink-0 rounded-xs">
                  <img
                    src={item.productImage || '/images/hero/hero-still-life.jpg'}
                    alt={item.productName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-serif text-lg font-medium text-ink truncate">
                    {item.productName}
                  </h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    Colour: {item.colorName}
                  </p>
                  {item.productCategory && item.productSlug && (
                    <Link
                      href={`/${item.productCategory}/${item.productSlug}`}
                      className="text-[11px] text-gold-deep hover:underline mt-1 inline-block"
                    >
                      View Product Page →
                    </Link>
                  )}
                </div>
              </div>

              {isUnavailable ? (
                <p className="text-xs text-text-muted">
                  This item is no longer linked to an active catalogue entry.
                </p>
              ) : state.submitted ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xs flex items-start gap-2.5 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Thank you! Your review has been received.</p>
                    <p className="text-emerald-800 mt-0.5">
                      {item.existingStatus === 'approved'
                        ? 'Your review is live on the product page.'
                        : 'It will appear on the product page once checked for spam and abuse.'}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => handleSubmitItem(e, item)} className="space-y-4">
                  <div>
                    <span className="block text-xs font-medium text-ink uppercase tracking-wider mb-2">
                      Your Rating
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => updateItemState(item.orderItemId, { rating: star })}
                          aria-label={`Rate ${star} out of 5 stars`}
                          className="p-1.5 hover:scale-110 transition-transform focus:outline-none cursor-pointer"
                        >
                          <Star
                            className={`w-6 h-6 ${
                              star <= state.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-line fill-transparent hover:text-amber-400/60'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-xs text-text-muted">{state.rating} / 5</span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`name-${item.orderItemId}`}
                      className="block text-xs font-medium text-ink uppercase tracking-wider mb-1.5"
                    >
                      Name to Display
                    </label>
                    <input
                      id={`name-${item.orderItemId}`}
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={state.customerName}
                      onChange={(e) =>
                        updateItemState(item.orderItemId, { customerName: e.target.value })
                      }
                      placeholder="e.g. Nusrat J."
                      className="w-full bg-paper border border-line px-3 py-2 text-sm text-ink focus:border-gold outline-none rounded-xs"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`comment-${item.orderItemId}`}
                      className="block text-xs font-medium text-ink uppercase tracking-wider mb-1.5"
                    >
                      Your Honest Review
                    </label>
                    <textarea
                      id={`comment-${item.orderItemId}`}
                      required
                      minLength={5}
                      maxLength={1500}
                      rows={3}
                      value={state.comment}
                      onChange={(e) =>
                        updateItemState(item.orderItemId, { comment: e.target.value })
                      }
                      placeholder="Share how the finish, fit, packaging, and delivery worked for you..."
                      className="w-full bg-paper border border-line px-3 py-2 text-sm text-ink focus:border-gold outline-none rounded-xs resize-y"
                    />
                  </div>

                  {state.error && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{state.error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={state.submitting}
                    className="px-6 py-2.5 bg-gold hover:bg-gold-light text-ink text-xs font-semibold uppercase tracking-wider rounded-xs transition-colors inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {state.submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>Submit Verified Review</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
