import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Track Your Parcel',
  description:
    'Track your Adorous Fashion Cash on Delivery order in real time using your Order ID or phone number for live courier updates in Bangladesh.',
  alternates: {
    canonical: 'https://adorousfashion.store/track-order',
  },
  openGraph: {
    title: 'Track Your Parcel | Adorous Fashion',
    description:
      'Track your Adorous Fashion Cash on Delivery order in real time using your Order ID or phone number for live courier updates in Bangladesh.',
    url: 'https://adorousfashion.store/track-order',
    siteName: 'Adorous Fashion',
    locale: 'en_BD',
    type: 'website',
  },
};

export default function TrackOrderLayout({ children }: { children: React.ReactNode }) {
  return children;
}
