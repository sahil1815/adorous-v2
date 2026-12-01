import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Artisanal Keepsake Gift Boxes',
  description:
    'Curated festive gift boxes, bridal trousseau sets, and velvet keepsake boxes by Adorous Fashion with Cash on Delivery across Bangladesh.',
  alternates: {
    canonical: 'https://adorousfashion.store/gifting',
  },
  openGraph: {
    title: 'Artisanal Keepsake Gift Boxes | Adorous Fashion',
    description:
      'Curated festive gift boxes, bridal trousseau sets, and velvet keepsake boxes by Adorous Fashion with Cash on Delivery across Bangladesh.',
    url: 'https://adorousfashion.store/gifting',
    siteName: 'Adorous Fashion',
    locale: 'en_BD',
    type: 'website',
  },
};

export default function GiftingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
