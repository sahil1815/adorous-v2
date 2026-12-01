'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Review, ReviewStatus } from '@/types';
import { SEED_REVIEWS, isReviewForProduct } from '@/data/reviews';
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
}

const ReviewsContext = createContext<ReviewsContextType | undefined>(undefined);


const SEED_VERSION = 'v6_20261004_exact_slug_matching';

export const ReviewsProvider = ({ children }: { children: ReactNode }) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    try {
      const storedVersion = typeof window !== 'undefined' ? localStorage.getItem('adorous_reviews_version') : null;
      const stored = typeof window !== 'undefined' ? localStorage.getItem('adorous_reviews') : null;

      if (stored && storedVersion === SEED_VERSION) {
        const parsed: Review[] = JSON.parse(stored);
        setReviews(parsed);
      } else {
        // Upgrade / fresh seed migration:
        // Always load full SEED_REVIEWS, plus any genuine user-submitted reviews (not old seeds, and not Manik fallback)
        let userReviews: Review[] = [];
        if (stored) {
          try {
            const parsed: Review[] = JSON.parse(stored);
            const seedIds = new Set(SEED_REVIEWS.map((r) => r.id));
            userReviews = parsed.filter(
              (r) =>
                !seedIds.has(r.id) &&
                !r.id.startsWith('seed-rev-') &&
                r.customerName !== 'Manik'
            );
          } catch (err) {
            console.warn('Failed parsing previous reviews, resetting to fresh seeds', err);
          }
        }

        const merged = [...SEED_REVIEWS, ...userReviews];
        setReviews(merged);
        if (typeof window !== 'undefined') {
          localStorage.setItem('adorous_reviews', JSON.stringify(merged));
          localStorage.setItem('adorous_reviews_version', SEED_VERSION);
        }
      }
    } catch (e) {
      console.error('Error loading reviews from localStorage:', e);
      setReviews(SEED_REVIEWS);
    }
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (isLoaded && typeof window !== 'undefined') {
      localStorage.setItem('adorous_reviews', JSON.stringify(reviews));
    }
  }, [reviews, isLoaded]);

  const addReview = (
    productId: string,
    customerName: string,
    rating: number,
    comment: string,
    photoUrl?: string,
    colorwayName?: string
  ) => {
    const newReview: Review = {
      id: `rev-${Date.now()}`,
      productId,
      customerName,
      rating,
      comment,
      photoUrl,
      colorwayName,
      status: 'pending', // All new reviews require admin approval
      createdAt: new Date().toISOString(),
    };
    setReviews((prev) => [newReview, ...prev]);
  };

  const updateReviewStatus = (reviewId: string, status: ReviewStatus) => {
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, status } : r))
    );
  };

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
