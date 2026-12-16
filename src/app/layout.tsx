import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
import "./globals.css";
import AnnouncementBar from "@/components/layout/AnnouncementBar";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileStickyBar from "@/components/layout/MobileStickyBar";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { InventoryProvider } from "@/context/InventoryContext";
import { CouponsProvider } from "@/context/CouponsContext";
import { ReviewsProvider } from "@/context/ReviewsContext";
import { ProductOrderingProvider } from "@/context/ProductOrderingContext";
import { LandingPagesProvider } from "@/context/LandingPagesContext";
import { CustomerAuthProvider } from "@/context/CustomerAuthContext";
import { NewVisitorOfferProvider } from "@/context/NewVisitorOfferContext";
import StorefrontLayoutWrapper from "@/components/layout/StorefrontLayoutWrapper";
import MetaPixel from "@/components/analytics/MetaPixel";
import GoogleAnalytics from "@/components/analytics/GoogleAnalytics";
import WebMcpProvider from "@/components/agent/WebMcpProvider";
import BuildRecoveryListener from "@/components/layout/BuildRecoveryListener";
import { getServerBuildId } from "@/lib/buildId";
import { STORE_CONFIG } from "@/lib/storeConfig";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const jost = Jost({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-jost",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#FAF8F4",
};

export const metadata: Metadata = {
  metadataBase: new URL(STORE_CONFIG.siteUrl),
  title: {
    default: "Adorous Fashion — Fine Jewelry, Churi & Ladies' Bags | Bangladesh",
    template: "%s | Adorous Fashion",
  },
  description: STORE_CONFIG.description,
  openGraph: {
    title: "Adorous Fashion — Fine Jewelry, Churi & Ladies' Bags | Bangladesh",
    description: STORE_CONFIG.description,
    siteName: STORE_CONFIG.brandName,
    images: [
      {
        url: STORE_CONFIG.defaultOgImage.url,
        width: STORE_CONFIG.defaultOgImage.width,
        height: STORE_CONFIG.defaultOgImage.height,
        alt: STORE_CONFIG.defaultOgImage.alt,
      },
    ],
    locale: "en_BD",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Adorous Fashion — Fine Jewelry, Churi & Ladies' Bags | Bangladesh",
    description: STORE_CONFIG.description,
    images: [STORE_CONFIG.defaultOgImage.url],
  },
  icons: {
    icon: [
      { url: '/images/logo/logo-monogram.png' },
      { url: '/favicon.ico' },
    ],
    shortcut: '/images/logo/logo-monogram.png',
    apple: '/images/logo/logo-monogram.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fbPixelId =
    process.env.FACEBOOK_PIXEL_ID ||
    process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID ||
    process.env.META_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID;

  const gaMeasurementId =
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
    process.env.GA_MEASUREMENT_ID;

  const serverBuildId = getServerBuildId();

  return (
    <html lang="en" className={`${cormorant.variable} ${jost.variable}`}>
      <body className="min-h-screen flex flex-col w-full max-w-full overflow-x-hidden bg-paper text-ink selection:bg-gold-light selection:text-ink">
        <InventoryProvider>
          <CouponsProvider>
            <ReviewsProvider>
              <ProductOrderingProvider>
                <LandingPagesProvider>
                  <CartProvider>
                    <WishlistProvider>
                      <CustomerAuthProvider>
                        <NewVisitorOfferProvider>
                          <StorefrontLayoutWrapper>
                            {children}
                          </StorefrontLayoutWrapper>
                        </NewVisitorOfferProvider>
                      </CustomerAuthProvider>
                    </WishlistProvider>
                  </CartProvider>
                </LandingPagesProvider>
              </ProductOrderingProvider>
            </ReviewsProvider>
          </CouponsProvider>
        </InventoryProvider>
        <MetaPixel pixelId={fbPixelId} />
        <GoogleAnalytics gaId={gaMeasurementId} />
        <WebMcpProvider />
        <BuildRecoveryListener initialBuildId={serverBuildId} />
      </body>
    </html>
  );
}
