import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Curated Gift Boxes & Trousseau Suites',
  description:
    'Curated festive gift boxes and bridal trousseau jewelry & churi sets by Adorous Fashion with Cash on Delivery across Bangladesh.',
  path: '/gifting',
});

export default function GiftingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
