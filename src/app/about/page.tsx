import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { ShieldCheck, Sparkles, Truck, Heart, ArrowRight, MessageCircle, Gem, Compass, Feather } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Our Story & Vision',
  description:
    'Discover Adorous Fashion in Rajshahi: curated South Asian fine jewelry sets, churi bangles, PU leather bags, and accessories across Bangladesh.',
  alternates: {
    canonical: 'https://adorousfashion.store/about',
  },
  openGraph: {
    title: 'Our Story & Vision | Adorous Fashion',
    description:
      'Discover Adorous Fashion in Rajshahi: curated South Asian fine jewelry sets, churi bangles, PU leather bags, and accessories across Bangladesh.',
    url: 'https://adorousfashion.store/about',
    siteName: 'Adorous Fashion',
    images: [
      {
        url: '/images/hero/hero-still-life.jpg',
        width: 1200,
        height: 675,
        alt: 'Adorous Still Life Philosophy on Limestone Plinth',
      },
    ],
    locale: 'en_BD',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Our Story & Vision | Adorous Fashion',
    description:
      'Curated South Asian fine jewelry, churi stacks, PU leather bags, and accessories captured exclusively in still-life photography.',
    images: ['/images/hero/hero-still-life.jpg'],
  },
};

export default function AboutPage() {
  return (
    <div className="bg-paper min-h-screen">
      {/* Editorial Hero Header */}
      <section className="relative border-b border-line bg-[#F7F4EC] py-14 sm:py-20 overflow-hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-4">
          <nav className="flex items-center justify-center space-x-2 text-xs text-text-muted tracking-wider uppercase mb-2">
            <Link href="/" className="hover:text-ink transition-colors">Home</Link>
            <span>/</span>
            <span className="text-ink font-medium">Our Story</span>
          </nav>

          <span className="text-[11px] font-semibold tracking-[0.25em] text-gold-ink uppercase block">
            Adorous Fashion · Rajshahi
          </span>
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-serif text-ink font-normal tracking-tight">
            The Craft of Stillness
          </h1>
          <p className="text-xs sm:text-base text-text-muted max-w-2xl mx-auto leading-relaxed">
            Based in Rajshahi, Bangladesh, Adorous Fashion curates fine jewelry sets, churi stacks, PU leather ladies&apos; bags, and lifestyle accessories presented exclusively through still-life photography.
          </p>
        </div>
      </section>

      {/* Narrative Section 1: The Still-Life Philosophy */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 border-b border-line">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          <div className="lg:col-span-6 relative">
            <div className="relative aspect-[4/5] bg-stone rounded-[2px] overflow-hidden border border-line shadow-sm">
              <Image
                src="/images/hero/hero-still-life.jpg"
                alt="Adorous Still Life Philosophy on Limestone Plinth"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-center"
              />
              <div className="absolute bottom-3 left-3 bg-sand/80 backdrop-blur-sm text-gold-deep text-[10px] tracking-widest uppercase px-3 py-1 font-semibold">
                Pure Still Life Photography
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2">
              <span className="text-[11px] font-semibold tracking-[0.2em] text-gold-ink uppercase">
                The Sovereign Aesthetic
              </span>
              <h2 className="text-2xl sm:text-4xl font-serif text-ink font-normal leading-snug">
                Why You Will Never See a Human Model on Adorous
              </h2>
            </div>

            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              We make an uncompromising aesthetic pledge: <strong>zero human faces, zero models, and zero distracting silhouettes</strong> anywhere across our digital storefront.
            </p>

            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              When jewelry is draped over a model, attention is stolen by posture and vanity. But when a gold-tone choker rests upon a warm limestone plinth, or churis stack upon a velvet tray, you observe the filigree work, stone settings, and pearl accents clearly.
            </p>

            <div className="pt-2 border-t border-line space-y-3">
              <div className="flex items-start space-x-3 text-xs text-ink/85">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-deep mt-1.5 shrink-0" />
                <span><strong>Architectural Warm Stone:</strong> Natural limestone and travertine plinths that reveal genuine metal undertones.</span>
              </div>
              <div className="flex items-start space-x-3 text-xs text-ink/85">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-deep mt-1.5 shrink-0" />
                <span><strong>Velvet Neckforms & Display Busts:</strong> Museum-grade presentation allowing you to gauge weight, balance, and scale.</span>
              </div>
              <div className="flex items-start space-x-3 text-xs text-ink/85">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-deep mt-1.5 shrink-0" />
                <span><strong>Macro Filigree Integrity:</strong> Uncompromising clarity on gemstone prongs, clasps, and stitching.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* The 4 Pillars of Adorous */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 border-b border-line">
        <div className="text-center max-w-xl mx-auto mb-14 space-y-2">
          <span className="text-[11px] font-semibold tracking-[0.2em] text-gold-ink uppercase">
            Quality Standards
          </span>
          <h2 className="text-2xl sm:text-4xl font-serif text-ink font-normal">
            Four Pillars of Adorous
          </h2>
          <p className="text-xs text-text-muted">
            Selected specifically for South Asian festivities, climate, and lasting quality.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="p-6 bg-sand/30 border border-line/80 space-y-3 rounded-xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center text-gold-deep">
                <Gem className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg text-ink font-medium">Anti-Tarnish &amp; Hypoallergenic Finish</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Curated brass and alloy pieces with gold-tone or oxidized finishes, sealed with an anti-tarnish, hypoallergenic protective coat for comfortable wear — backed by our 6-month warranty on jewelry, churi, and earrings.
              </p>
            </div>
            <span className="text-[10px] text-gold-ink font-semibold tracking-wider uppercase pt-2">
              6-Month Jewelry Warranty
            </span>
          </div>

          <div className="p-6 bg-sand/30 border border-line/80 space-y-3 rounded-xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center text-gold-deep">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg text-ink font-medium">Hand Knuckle Sizing</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Traditional churi bangles slide over the hand knuckles, not the wrist. We offer standard 2-4, 2-6, and 2-8 bangle sizes with our 7-day size and style exchange.
              </p>
            </div>
            <span className="text-[10px] text-gold-ink font-semibold tracking-wider uppercase pt-2">
              7-Day Size Exchange
            </span>
          </div>

          <div className="p-6 bg-sand/30 border border-line/80 space-y-3 rounded-xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center text-gold-deep">
                <Feather className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg text-ink font-medium">Structured PU Leather &amp; Tweed Bags</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Structured PU leather satchels, woven tweed handbags, and everyday commuter totes designed to hold their shape, backed by our 1-year quality guarantee on bags.
              </p>
            </div>
            <span className="text-[10px] text-gold-ink font-semibold tracking-wider uppercase pt-2">
              1-Year Bag Guarantee
            </span>
          </div>

          <div className="p-6 bg-sand/30 border border-line/80 space-y-3 rounded-xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center text-gold-deep">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg text-ink font-medium">Practical Lifestyle Pieces</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Compact UV-protective folding umbrellas with reinforced frames and ambient bedside lamps, each inspected prior to dispatch across all 64 districts.
              </p>
            </div>
            <span className="text-[10px] text-gold-ink font-semibold tracking-wider uppercase pt-2">
              Inspected Before Dispatch
            </span>
          </div>
        </div>
      </section>

      {/* The Rajshahi Dispatch & Courier Promise */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="bg-sand text-ink p-8 sm:p-14 rounded-[2px] border border-gold/30 relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <span className="text-[11px] font-semibold text-gold tracking-[0.2em] uppercase">
                Adorous Fashion Studio
              </span>
              <h2 className="text-2xl sm:text-4xl font-serif text-ink">
                Premium Curation. Doorstep Cash on Delivery.
              </h2>
              <p className="text-xs sm:text-sm text-ink/75 leading-relaxed max-w-2xl">
                Every order placed with Adorous Fashion is inspected, carefully packed in protective packaging, and confirmed with you on WhatsApp before dispatch. We ship across all 64 districts with zero advance payment required.
              </p>
              <div className="pt-2 flex flex-wrap gap-6 text-xs text-gold-deep">
                <span>✓ 1–2 Days Delivery in Dhaka (৳80)</span>
                <span>✓ 2–4 Days Outside Dhaka (৳130)</span>
                <span>✓ Free Delivery on ৳2,000+</span>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-3 justify-center items-start lg:items-end">
              <Link
                href="/shop"
                className="w-full sm:w-auto px-8 py-3.5 bg-gold hover:bg-gold-light text-ink font-semibold text-xs tracking-wider uppercase rounded-xs transition-all flex items-center justify-center space-x-2 shadow-md"
              >
                <span>Explore The Collection</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <a
                href="https://wa.me/8801577731381?text=Hello%20Adorous%20Fashion,%20I%20would%20like%20to%20learn%20more%20about%20your%20pieces."
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-8 py-3.5 bg-sand-soft hover:bg-sand-deep text-ink border border-white/20 font-medium text-xs tracking-wider uppercase rounded-xs transition-all flex items-center justify-center space-x-2"
              >
                <MessageCircle className="w-3.5 h-3.5 text-whatsapp" />
                <span>Message Our Stylist</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
