import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Track Your Parcel',
  description:
    'Check the delivery status of your Adorous Fashion order using your Order ID or phone number.',
  path: '/track-order',
  noindex: true,
});

export default function TrackOrderLayout({ children }: { children: React.ReactNode }) {
  return children;
}
