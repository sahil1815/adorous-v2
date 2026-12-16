'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Product, Review } from '@/types';

interface ReviewSectionProps {
  product: Product;
  initialReviews?: Review[];
}

export default function ReviewSection({ product, initialReviews = [] }: ReviewSectionProps) {
  const displayReviews = initialReviews.filter((r) => r.status === 'approved');

  const averageRating =
    displayReviews.length > 0
      ? (
          displayReviews.reduce((acc, rev) => acc + rev.rating, 0) /
          displayReviews.length
        ).toFixed(1)
      : null;

  return (
    <section aria-labelledby="reviews-heading" className="mt-14 pt-10 border-t border-line">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.2em] uppercase text-gold-ink">
            Verified Buyers Only
          </div>
          <h2 id="reviews-heading" className="font-serif text-xl sm:text-2xl text-ink font-semibold mt-0.5">
            Customer Reviews {displayReviews.length > 0 ? `(${displayReviews.length})` : ''}
          </h2>
        </div>

        <p className="text-[11px] text-text-muted flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-gold-deep shrink-0" />
          <span>Invited via WhatsApp after order delivery</span>
        </p>
      </div>

      {displayReviews.length === 0 ? (
        <div className="p-6 sm:p-8 bg-sand/20 border border-line rounded-lg text-center space-y-1.5">
          <p className="text-sm font-medium text-ink">
            No verified buyer reviews yet for {product.name}.
          </p>
          <p className="text-xs text-text-muted max-w-lg mx-auto leading-relaxed">
            Only buyers whose orders have been delivered receive a review link on WhatsApp. Reviews are checked only for spam or abuse and are never filtered by star rating.
          </p>
        </div>
      ) : (
        <>
          {/* Rating Breakdown Card (Only shown when real reviews exist) */}
          <div className="mb-8 p-4 sm:p-5 bg-paper border border-line rounded-lg flex items-center justify-between gap-4 shadow-xs">
            <div className="flex flex-col items-center justify-center shrink-0 pr-4 sm:pr-8 border-r border-line min-w-[110px] sm:min-w-[130px]">
              <div className="text-3xl sm:text-4xl font-bold text-ink flex items-center gap-1.5">
                <span>{averageRating}</span>
                <span className="text-amber-500 text-2xl sm:text-3xl" aria-hidden="true">★</span>
              </div>
              <span className="text-[11px] text-text-muted mt-1 text-center whitespace-nowrap">
                Based on {displayReviews.length} verified {displayReviews.length === 1 ? 'review' : 'reviews'}
              </span>
            </div>

            <div className="flex-1 space-y-1.5 max-w-sm">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = displayReviews.filter((r) => r.rating === star).length;
                const percentage = (count / displayReviews.length) * 100;
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-5 text-right font-medium text-ink flex items-center justify-end gap-0.5">
                      {star} <span className="text-amber-500 text-[10px]" aria-hidden="true">★</span>
                    </span>
                    <div className="flex-1 h-2 bg-sand/70 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gold-deep rounded-full transition-all duration-500"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="w-4 text-left text-text-muted tabular-nums text-[11px]">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3.5">
            {displayReviews.map((review) => {
              const dateObj = new Date(review.createdAt);
              const formattedDate = !isNaN(dateObj.getTime())
                ? `${String(dateObj.getDate()).padStart(2, '0')}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${dateObj.getFullYear()}`
                : '';

              return (
                <article key={review.id} className="p-4 bg-paper border border-line rounded-lg shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-ink text-sm">{review.customerName}</h3>
                      <span className="text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-xs">
                        Verified Buyer
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-500" aria-label={`Rated ${review.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <span key={star} className="text-sm" aria-hidden="true">
                          {star <= review.rating ? '★' : '☆'}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="text-[11px] text-text-muted mt-0.5 mb-2 flex items-center gap-2">
                    {review.colorwayName && <span>Colour: {review.colorwayName}</span>}
                    {review.colorwayName && formattedDate && <span>•</span>}
                    {formattedDate && <span>{formattedDate}</span>}
                  </div>

                  <p className="text-xs sm:text-sm text-ink/90 leading-relaxed">
                    {review.comment}
                  </p>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
