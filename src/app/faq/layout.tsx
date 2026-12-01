import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description:
    'Answers on Cash on Delivery, shipping fees, 7-day doorstep exchange, 6-month guarantee, and churi bangle sizing across Bangladesh.',
  alternates: {
    canonical: 'https://adorousfashion.store/faq',
  },
  openGraph: {
    title: 'Frequently Asked Questions | Adorous Fashion',
    description:
      'Answers on Cash on Delivery, shipping fees, 7-day doorstep exchange, 6-month guarantee, and churi bangle sizing across Bangladesh.',
    url: 'https://adorousfashion.store/faq',
    siteName: 'Adorous Fashion',
    locale: 'en_BD',
    type: 'website',
  },
};

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return children;
}
