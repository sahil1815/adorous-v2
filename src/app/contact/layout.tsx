import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact Atelier & Concierge',
  description:
    'Contact Adorous Fashion via WhatsApp (+8801577731381), phone, or email for jewelry styling advice, churi sizing, and order support.',
  alternates: {
    canonical: 'https://adorousfashion.store/contact',
  },
  openGraph: {
    title: 'Contact Atelier & Concierge | Adorous Fashion',
    description:
      'Contact Adorous Fashion via WhatsApp (+8801577731381), phone, or email for jewelry styling advice, churi sizing, and order support.',
    url: 'https://adorousfashion.store/contact',
    siteName: 'Adorous Fashion',
    locale: 'en_BD',
    type: 'website',
  },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
