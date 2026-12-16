import React from 'react';
import Link from 'next/link';
import { ChevronDown, MessageCircle, ShieldCheck, Truck, RotateCcw, Gem } from 'lucide-react';
import { STORE_CONFIG } from '@/lib/storeConfig';

interface FaqItem {
  question: string;
  answer: string;
}

interface FaqCategory {
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  items: FaqItem[];
}

const FAQ_DATA: FaqCategory[] = [
  {
    category: 'Cash on Delivery & Advance Payment',
    icon: ShieldCheck,
    items: [
      {
        question: 'Do I have to pay any advance via bKash or Nagad before delivery?',
        answer: `No. Cash on Delivery (COD) across all 64 districts in Bangladesh requires zero advance payment for standard orders. You pay 100% of your bill to the courier delivery agent when the parcel arrives. If you prefer digital payment, bKash and Nagad are also accepted.`,
      },
      {
        question: 'Can I check the parcel before paying the delivery rider?',
        answer:
          'Yes, you can inspect the exterior condition of the transit parcel, tamper-evident seal, and printed invoice before handing payment to the courier rider.',
      },
      {
        question: 'Why does Adorous Fashion confirm orders via WhatsApp before dispatch?',
        answer: `Pre-dispatch WhatsApp confirmation (${STORE_CONFIG.contact.phoneDisplay}) lets our team confirm your full address, area landmark, and selected churi size or color before handing the parcel to the courier, preventing delivery mistakes and delays.`,
      },
      {
        question: 'Can I place an order directly through WhatsApp?',
        answer: `Yes. Every product page and cart view has an "Order via WhatsApp" button with your selected items pre-filled, or you can message us directly at ${STORE_CONFIG.contact.phoneDisplay}.`,
      },
    ],
  },
  {
    category: 'Delivery Outside Dhaka & Shipping Fees',
    icon: Truck,
    items: [
      {
        question: 'How does delivery outside Dhaka work, and what are the fees and timelines?',
        answer: `We deliver to all 64 districts across Bangladesh via ${STORE_CONFIG.delivery.couriers.join(' and ')}. Inside Dhaka: ৳${STORE_CONFIG.delivery.dhakaFee} flat fee (${STORE_CONFIG.delivery.dhakaDays}). Outside Dhaka (all other 63 districts): ৳${STORE_CONFIG.delivery.outsideDhakaFee} flat fee (${STORE_CONFIG.delivery.outsideDhakaDays}). Orders of ৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()} and above qualify for free delivery nationwide.`,
      },
      {
        question: 'Is there a minimum order for free delivery?',
        answer: `Yes — orders with a subtotal of ৳${STORE_CONFIG.delivery.freeDeliveryThreshold.toLocaleString()} or above automatically receive complimentary free delivery anywhere in Bangladesh.`,
      },
    ],
  },
  {
    category: '7-Day Exchange Steps & Churi Sizing',
    icon: RotateCcw,
    items: [
      {
        question: 'What are the steps for a 7-day size or style exchange?',
        answer: `1) Message our WhatsApp desk at ${STORE_CONFIG.contact.phoneDisplay} within 7 calendar days of delivery with your Order ID and requested size or piece. 2) Keep the item unworn in its original packaging with tags intact. 3) Our team confirms replacement stock and dispatches a courier exchange — the rider delivers the replacement and collects the original item at your door. Transit damage or manufacturing defects are replaced at zero cost.`,
      },
      {
        question: 'How do I choose between churi sizes 2-4, 2-6, and 2-8?',
        answer:
          'Rigid bangles slide over the hand knuckles, not the wrist. Bring your thumb and little finger together, wrap a string or measuring tape around the widest part of your knuckles, and compare against a ruler: 2-4 (57 mm diameter / 7.0"–7.5" knuckle circumference) fits petite hands, 2-6 (60 mm / 7.5"–8.0") is the standard fit (~70% of Bangladeshi women), and 2-8 (64 mm / 8.0"–8.5") offers a wider fit.',
      },
    ],
  },
  {
    category: 'Warranty & Jewelry Care in Humid Weather',
    icon: Gem,
    items: [
      {
        question: 'What warranty do jewelry, churi, earrings, and bags carry?',
        answer: `Jewelry sets, churi, and earrings carry a 6-month warranty covering plating color longevity and stone setting under normal wear. Ladies' bags carry a 1-year quality guarantee covering stitching, zippers, and metal hardware against manufacturing defects. To claim, send your Order ID and a clear photo of the issue to WhatsApp ${STORE_CONFIG.contact.phoneDisplay}.`,
      },
      {
        question: 'How do I prevent tarnish on plated jewelry in Bangladesh’s humid weather?',
        answer:
          'Apply perfume, hairspray, lotion, and body mist before putting on your jewelry, and wait until skin is dry. Wipe each piece gently with a soft dry cloth after wear to remove sweat and humidity, then store it in a dry pouch or box away from bathroom moisture.',
      },
      {
        question: 'Why does Adorous Fashion only use still-life photography without human models?',
        answer:
          'We photograph every piece exclusively on warm stone plinths, velvet display forms, and keepsake trays so you can inspect the exact finish, stone work, and proportions without visual distraction — with zero human models or faces anywhere on the site.',
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <div className="bg-paper min-h-screen">
      {/* Header */}
      <section className="border-b border-line bg-[#F7F5EE] py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-3">
          <nav aria-label="Breadcrumb" className="flex items-center justify-center space-x-2 text-xs text-text-muted tracking-wider uppercase mb-2">
            <Link href="/" className="hover:text-ink transition-colors">Home</Link>
            <span>/</span>
            <span className="text-ink font-medium">FAQ</span>
          </nav>
          <span className="text-[11px] font-semibold tracking-[0.25em] text-gold-ink uppercase block">
            Common Questions Answered
          </span>
          <h1 className="text-3xl sm:text-5xl font-serif text-ink font-normal tracking-tight">
            Frequently Asked Questions
          </h1>
          <p className="text-xs sm:text-sm text-text-muted max-w-xl mx-auto leading-relaxed">
            Direct answers on Cash on Delivery, shipping fees, parcel checks, 7-day exchange steps, warranty coverage, and caring for plated jewelry in Bangladesh.
          </p>
        </div>
      </section>

      {/* Main FAQ Accordions (SSR native <details> — all answers visible in HTML without JS) */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-12">
        {FAQ_DATA.map((catGroup) => {
          const IconComponent = catGroup.icon;
          return (
            <section key={catGroup.category} className="space-y-4">
              <div className="flex items-center space-x-2.5 pb-2 border-b border-line text-ink">
                <div className="w-7 h-7 rounded-full bg-gold/20 flex items-center justify-center text-gold-deep">
                  <IconComponent className="w-3.5 h-3.5" />
                </div>
                <h2 className="font-serif text-lg sm:text-xl font-medium">
                  {catGroup.category}
                </h2>
              </div>

              <div className="divide-y divide-line border border-line bg-sand/20 rounded-xs">
                {catGroup.items.map((item, idx) => (
                  <details key={idx} open className="group transition-colors">
                    <summary className="list-none cursor-pointer w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 text-xs sm:text-sm font-medium text-ink hover:text-gold-deep transition-colors">
                      <span>{item.question}</span>
                      <ChevronDown className="w-4 h-4 text-text-muted shrink-0 transition-transform duration-200 group-open:rotate-180 group-open:text-gold-deep" />
                    </summary>
                    <div className="px-4 pb-4 sm:px-5 sm:pb-5 text-xs text-text-muted leading-relaxed pt-0">
                      <p>{item.answer}</p>
                    </div>
                  </details>
                ))}
              </div>
            </section>
          );
        })}

        {/* Still Have Questions? */}
        <div className="pt-8 border-t border-line text-center space-y-4 p-8 bg-[#FAF7F0] border border-line rounded-xs">
          <h2 className="font-serif text-xl sm:text-2xl text-ink">
            Still Have a Question?
          </h2>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            Message our team on WhatsApp ({STORE_CONFIG.contact.phoneDisplay}) or email{' '}
            <a href={`mailto:${STORE_CONFIG.contact.email}`} className="underline text-gold-deep">
              {STORE_CONFIG.contact.email}
            </a>{' '}
            for sizing help or order updates.
          </p>
          <a
            href={`${STORE_CONFIG.contact.whatsappUrl}?text=Hello%20Adorous%20Fashion,%20I%20have%20a%20question.`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center space-x-2 px-6 py-3 bg-gold hover:bg-gold-light text-ink text-xs font-semibold uppercase tracking-wider rounded-xs transition-colors shadow-sm"
          >
            <MessageCircle className="w-4 h-4 text-emerald-800" />
            <span>Chat Directly on WhatsApp</span>
          </a>
        </div>
      </main>
    </div>
  );
}
