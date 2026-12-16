import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Frequently Asked Questions',
  description:
    'Answers on Cash on Delivery across Bangladesh, parcel inspection, shipping fees (৳80 Dhaka / ৳130 outside, free on ৳2,000+), 7-day exchange, warranty, and churi sizing.',
  path: '/faq',
});

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return children;
}
