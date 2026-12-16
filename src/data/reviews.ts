import { Review } from '@/types';

// No placeholder or invented reviews. Real reviews are stored in the database
// and invited only from buyers with delivered orders.
export const SEED_REVIEWS: Review[] = [];

/**
 * Universal matcher that checks whether a review belongs to a given product.
 * Compares against slug or id, with clean prefix support and canonical catalogue fallbacks.
 */
export function isReviewForProduct(
  review: { productId: string },
  product: { id: string; slug?: string }
): boolean {
  if (!product || !review) return false;
  const revPid = review.productId;
  if (!revPid) return false;

  const canonicalAliases: Record<string, string[]> = {
    'moonlit-pearl-suite-2-piece-set': ['moonlit-pearl-set', 'prod-moonlit-pearl-set'],
    'moonlit-pearl-set': ['moonlit-pearl-suite-2-piece-set', 'prod-moonlit-pearl-set'],

    'the-everyday-casual-commuter-black-tote-bag': ['the-everyday-casual-commuter-tote', 'prod-the-everyday-casual-commuter-tote'],
    'the-everyday-casual-commuter-tote': ['the-everyday-casual-commuter-black-tote-bag', 'prod-the-everyday-casual-commuter-tote'],

    'the-croc-embossed-structured-satchel-black-bag': ['the-croc-structured-satchel', 'prod-the-croc-structured-satchel'],
    'the-croc-structured-satchel': ['the-croc-embossed-structured-satchel-black-bag', 'prod-the-croc-structured-satchel'],

    'imperial-purple-crystal-duo': ['luxe-floral-crystal-duo-2-piece-set', 'prod-luxe-floral-crystal-duo-2-piece-set'],
    'luxe-floral-crystal-duo-2-piece-set': ['imperial-purple-crystal-duo', 'prod-luxe-floral-crystal-duo-2-piece-set'],
  };

  if (product.slug) {
    if (revPid === product.slug) return true;
    if (revPid === `prod-${product.slug}`) return true;
    if (`prod-${revPid}` === product.slug) return true;
    if (revPid === product.id) return true;
    if (canonicalAliases[product.slug]?.includes(revPid)) return true;
    return false;
  }

  if (product.id) {
    if (revPid === product.id) return true;
    if (revPid === `prod-${product.id}`) return true;
    if (revPid === product.id.replace(/^prod-/, '')) return true;
    if (`prod-${revPid}` === product.id) return true;
    if (canonicalAliases[product.id]?.includes(revPid)) return true;
  }

  return false;
}

export function getSeededProductReviews(_product: { id: string; slug?: string }): Review[] {
  return [];
}
