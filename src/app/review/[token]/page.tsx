import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { getReviewInviteByToken } from '@/app/actions/reviewActions';
import VerifiedReviewForm from '@/components/review/VerifiedReviewForm';
import { AlertCircle } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Verified Buyer Review',
  description: 'Submit a verified review for your delivered Adorous Fashion order.',
  robots: {
    index: false,
    follow: false,
  },
};

interface ReviewInvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function ReviewInvitePage({ params }: ReviewInvitePageProps) {
  const { token } = await params;
  const invite = await getReviewInviteByToken(token);

  return (
    <div className="bg-paper min-h-screen py-12 sm:py-16">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="text-center space-y-2 border-b border-line pb-6">
          <span className="text-[11px] font-semibold tracking-[0.2em] text-gold-ink uppercase block">
            Verified Order Feedback
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-ink font-normal">
            Review Your Delivered Order
          </h1>
          <p className="text-xs sm:text-sm text-text-muted">
            Your feedback helps shoppers across Bangladesh know exactly what to expect.
          </p>
        </div>

        {!invite.valid || !invite.items ? (
          <div className="p-8 bg-sand/30 border border-line rounded-xs text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-amber-700 mx-auto" />
            <p className="text-sm text-ink font-medium">
              {invite.error || 'This review link is invalid or unavailable.'}
            </p>
            <Link
              href="/shop"
              className="inline-block px-6 py-2.5 bg-gold hover:bg-gold-light text-ink text-xs font-semibold uppercase tracking-wider rounded-xs transition-colors"
            >
              Browse Catalogue
            </Link>
          </div>
        ) : (
          <VerifiedReviewForm
            token={token}
            orderNumber={invite.orderNumber || ''}
            defaultName={invite.firstName || ''}
            items={invite.items}
          />
        )}
      </div>
    </div>
  );
}
