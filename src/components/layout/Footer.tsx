'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MessageCircle, ShieldCheck, Truck, RotateCcw, Award, Phone, Mail, MapPin } from 'lucide-react';
import { CATEGORIES } from '@/data/catalogue';
import { STORE_CONFIG } from '@/lib/storeConfig';

export default function Footer() {
  return (
    <footer className="w-full max-w-full overflow-hidden bg-white text-ink pt-16 pb-24 lg:pb-16 border-t border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Trust Pillars */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pb-12 border-b border-line text-center">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-paper border border-gold/40 flex items-center justify-center text-gold-deep">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h4 className="font-serif text-[11px] tracking-widest uppercase text-ink font-semibold">Cash on Delivery</h4>
            <p className="text-xs text-ink leading-relaxed px-2">Pay when your parcel arrives in hand across all 64 districts.</p>
          </div>

          <div className="flex flex-col items-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-paper border border-gold/40 flex items-center justify-center text-gold-deep">
              <Truck className="w-5 h-5" />
            </div>
            <h4 className="font-serif text-[11px] tracking-widest uppercase text-ink font-semibold">Fast Dispatch</h4>
            <p className="text-xs text-ink leading-relaxed px-2">Dhaka: {STORE_CONFIG.delivery.dhakaDays} (৳{STORE_CONFIG.delivery.dhakaFee}) · Outside Dhaka: {STORE_CONFIG.delivery.outsideDhakaDays} (৳{STORE_CONFIG.delivery.outsideDhakaFee}) · Free over ৳2,000.</p>
          </div>

          <div className="flex flex-col items-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-paper border border-gold/40 flex items-center justify-center text-gold-deep">
              <MessageCircle className="w-5 h-5 text-whatsapp" />
            </div>
            <h4 className="font-serif text-[11px] tracking-widest uppercase text-ink font-semibold">WhatsApp Confirmation</h4>
            <p className="text-xs text-ink leading-relaxed px-2">Direct personal confirmation before any order ships.</p>
          </div>

          <div className="flex flex-col items-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-paper border border-gold/40 flex items-center justify-center text-gold-deep">
              <RotateCcw className="w-5 h-5" />
            </div>
            <h4 className="font-serif text-[11px] tracking-widest uppercase text-ink font-semibold">7-Day Exchange</h4>
            <p className="text-xs text-ink leading-relaxed px-2">Hassle-free size and style exchange for complete peace of mind.</p>
          </div>
        </div>

        {/* Main Footer Links */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 py-12">
          {/* Brand Col */}
          <div className="md:col-span-4 space-y-5">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full overflow-hidden border border-gold/40 shrink-0 bg-paper">
                <Image
                  src="/images/logo/logo-monogram.png"
                  alt="Adorous Fashion"
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <span className="font-serif text-2xl tracking-[0.16em] text-ink font-semibold uppercase block leading-none">
                  Adorous
                </span>
                <span className="font-sans text-[10px] tracking-[0.25em] text-ink/70 uppercase block mt-1.5">
                  Fashion
                </span>
              </div>
            </div>
            <p className="text-xs text-ink leading-relaxed max-w-sm">
              Premium curated accessories and jewellery for discerning women in Bangladesh. Designed to be styled together across occasions, from festive celebrations to effortless everyday wear.
            </p>
            <div className="pt-2 flex flex-col space-y-2 text-xs">
              <a
                href="https://wa.me/8801577731381?text=Hello%20Adorous%20Fashion"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-2 px-3 sm:px-4 py-2 bg-paper hover:bg-stone border border-line text-ink text-[11px] sm:text-xs tracking-wider uppercase rounded-[2px] transition-colors max-w-full min-w-0"
              >
                <MessageCircle className="w-4 h-4 text-whatsapp shrink-0" />
                <span className="font-medium truncate">WhatsApp: 015-777-31381</span>
              </a>
              <div className="flex flex-col space-y-1.5 pt-1 text-ink/80 text-[11px]">
                <a
                  href="tel:+8801577731381"
                  className="inline-flex items-center space-x-2 hover:text-gold-deep transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-gold-deep shrink-0" />
                  <span>Call: +880 15-7773-1381</span>
                </a>
                <a
                  href="mailto:support@adorousfashion.store"
                  className="inline-flex items-center space-x-2 hover:text-gold-deep transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-gold-deep shrink-0" />
                  <span>Email: support@adorousfashion.store</span>
                </a>
                <span className="inline-flex items-center space-x-2 text-ink/60">
                  <MapPin className="w-3.5 h-3.5 text-gold-deep shrink-0" />
                  <span>Studio: Rajshahi, Bangladesh (All 64 districts)</span>
                </span>
              </div>
            </div>
          </div>

          {/* Categories Col */}
          <div className="md:col-span-3 space-y-4">
            <h5 className="font-serif text-[13px] tracking-[0.15em] uppercase text-ink font-semibold">
              The Collections
            </h5>
            <ul className="space-y-3 text-xs text-ink">
              <li>
                <Link href="/shop" className="hover:text-gold-deep transition-colors">
                  Explore All
                </Link>
              </li>
              {CATEGORIES.map((cat) => (
                <li key={cat.slug}>
                  <Link href={`/${cat.slug}`} className="hover:text-gold-deep transition-colors">
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/lookbook" className="hover:text-gold-deep font-medium transition-colors text-gold-deep">
                  Festive Lookbook 2026
                </Link>
              </li>
            </ul>
          </div>

          {/* Client Care & Legal Col */}
          <div className="md:col-span-2 space-y-4">
            <h5 className="font-serif text-[13px] tracking-[0.15em] uppercase text-ink font-semibold">
              Client Care & Legal
            </h5>
            <ul className="space-y-2.5 text-xs text-ink">
              <li>
                <Link href="/pricing" className="hover:text-gold-deep transition-colors font-semibold text-gold-deep">
                  Pricing & Product Catalogue
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-gold-deep transition-colors font-medium">
                  About Our Atelier
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-gold-deep transition-colors">
                  Contact Studio
                </Link>
              </li>
              <li>
                <Link href="/size-fit" className="hover:text-gold-deep transition-colors">
                  Churi Sizing Guide
                </Link>
              </li>
              <li>
                <Link href="/delivery-payment" className="hover:text-gold-deep transition-colors">
                  Delivery & COD Info
                </Link>
              </li>
              <li>
                <Link href="/returns-exchange" className="hover:text-gold-deep transition-colors">
                  Returns & Exchange Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-gold-deep transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-gold-deep transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-gold-deep transition-colors">
                  Frequently Asked Questions
                </Link>
              </li>
              <li>
                <Link href="/track-order" className="hover:text-gold-deep transition-colors">
                  Track Your Parcel
                </Link>
              </li>
            </ul>
          </div>

          {/* VIP Drop Broadcast Col */}
          <div className="md:col-span-3 space-y-4">
            <h5 className="font-serif text-[13px] tracking-[0.15em] uppercase text-ink font-semibold">
              The Private Drop List
            </h5>
            <p className="text-xs text-ink leading-relaxed">
              Receive private notifications when a new collection drops before public release.
            </p>
            <form className="space-y-2 pt-1" action="#" method="GET" onSubmit={(e) => e.preventDefault()}>
              <label htmlFor="footer-vip-whatsapp" className="sr-only">
                WhatsApp number for private drop notifications
              </label>
              <input
                id="footer-vip-whatsapp"
                type="tel"
                placeholder="Your WhatsApp number (e.g. 017XXXXXXXX)"
                className="w-full bg-paper border border-line px-4 py-2.5 text-xs text-ink placeholder:text-ink/50 focus:outline-none focus:border-gold-deep rounded-[2px]"
              />
              <button
                type="submit"
                className="w-full bg-gold hover:bg-gold-deep text-ink font-semibold text-xs tracking-widest uppercase py-3 px-4 transition-colors rounded-[2px]"
              >
                Join Private List
              </button>
            </form>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-line flex flex-col sm:flex-row items-center justify-between text-xs text-ink space-y-4 sm:space-y-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink/75">
            <span>© {new Date().getFullYear()} Adorous Fashion</span>
            <span className="hidden sm:inline">·</span>
            <Link href="/about" className="hover:text-gold-deep transition-colors">About</Link>
            <span>·</span>
            <Link href="/pricing" className="hover:text-gold-deep transition-colors font-medium">Pricing</Link>
            <span>·</span>
            <Link href="/contact" className="hover:text-gold-deep transition-colors">Contact</Link>
            <span>·</span>
            <Link href="/terms" className="hover:text-gold-deep transition-colors">Terms</Link>
            <span>·</span>
            <Link href="/privacy" className="hover:text-gold-deep transition-colors">Privacy</Link>
            <span>·</span>
            <Link href="/llms.txt" className="hover:text-gold-deep transition-colors font-mono text-[10px]">llms.txt</Link>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-2 text-[11px] font-medium text-ink/80">
            <span>Cash on Delivery (COD)</span>
            <span>bKash</span>
            <span>Nagad</span>
            <span>WhatsApp Verification</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
