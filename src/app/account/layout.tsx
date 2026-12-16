import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Customer Account',
  description: 'Manage your Adorous Fashion account, saved delivery addresses, and order history.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
