import { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Contact Boutique & Concierge',
  description:
    'Contact Adorous Fashion via WhatsApp (+880 15-7773-1381), phone, or email (support@adorousfashion.store) for churi sizing, order updates, and product inquiries.',
  path: '/contact',
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
