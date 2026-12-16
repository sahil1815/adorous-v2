'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Review, ReviewStatus } from '@/types';
import { isReviewForProduct } from '@/data/reviews';
export { isReviewForProduct };

interface ReviewsContextType {
  reviews: Review[];
  addReview: (
    productId: string,
    customerName: string,
    rating: number,
    comment: string,
    photoUrl?: string,
    colorwayName?: string
  ) => void;
  updateReviewStatus: (reviewId: string, status: ReviewStatus) => void;
  getReviewsForProduct: (productIdOrSlug: string, slug?: string) => Review[];
  getProductRating: (product: { id: string; slug?: string }) => { avg: number; count: number };
  refreshReviews: () => Promise<void>;
}

const ReviewsContext = createContext<ReviewsContextType | undefined>(undefined);

const REVIEW_CACHE_VERSION = 'v7_20261216_verified_db_only';

export const ReviewsProvider = ({ children }: { children: ReactNode }) => {
  const [reviews, setReviews] = useState<Review[]>([]);

  const refreshReviews = useCallback(async () => {
    try {
      const res = await fetch('/api/reviews', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.reviews)) {
          setReviews(data.reviews);
          return;
        }
      }
    } catch {
      // Fallback safely to empty array (never invent or restore seed reviews)
    }
    setReviews([]);
  }, []);

  useEffect(() => {
    let active = true;
    if (typeof window !== 'undefined') {
      try {
        const currentVersion = localStorage.getItem('adorous_reviews_version');
        if (currentVersion !== REVIEW_CACHE_VERSION) {
          localStorage.removeItem('adorous_reviews');
          localStorage.setItem('adorous_reviews_version', REVIEW_CACHE_VERSION);
        }
      } catch {}
    }
    fetch('/api/reviews', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.reviews)) {
          setReviews(data.reviews);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const addReview = useCallback(() => {
    // Unauthenticated client-side review submission is disabled.
    // Verified buyers submit reviews via their unique delivered-order link (/review/[token]).
  }, []);

  const updateReviewStatus = useCallback((reviewId: string, status: ReviewStatus) => {
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, status } : r))
    );
  }, []);

  const getReviewsForProduct = useCallback(
    (productIdOrSlug: string, slug?: string) => {
      return reviews.filter((r) =>
        isReviewForProduct(r, { id: productIdOrSlug, slug })
      );
    },
    [reviews]
  );

  const getProductRating = useCallback(
    (product: { id: string; slug?: string }) => {
      const matching = reviews.filter(
        (r) => r.status === 'approved' && isReviewForProduct(r, product)
      );
      if (matching.length === 0) return { avg: 0, count: 0 };
      const sum = matching.reduce((acc, r) => acc + r.rating, 0);
      return { avg: sum / matching.length, count: matching.length };
    },
    [reviews]
  );

  return (
    <ReviewsContext.Provider
      value={{
        reviews,
        addReview,
        updateReviewStatus,
        getReviewsForProduct,
        getProductRating,
        refreshReviews,
      }}
    >
      {children}
    </ReviewsContext.Provider>
  );
};

export const useReviews = () => {
  const context = useContext(ReviewsContext);
  if (context === undefined) {
    throw new Error('useReviews must be used within a ReviewsProvider');
  }
  return context;
};
