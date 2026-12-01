export const ROOT_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'MerchantReturnPolicy',
      '@id': 'https://adorousfashion.store/#return-policy',
      applicableCountry: 'BD',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7,
      returnMethod: 'https://schema.org/ReturnByMail',
      returnFees: 'https://schema.org/FreeReturn',
    },
    {
      '@type': ['Organization', 'OnlineStore', 'JewelryStore'],
      '@id': 'https://adorousfashion.store/#organization',
      name: 'Adorous Fashion',
      alternateName: ['Adorous Fashion BD', 'Adorous Fashion Dhaka'],
      url: 'https://adorousfashion.store',
      logo: {
        '@type': 'ImageObject',
        '@id': 'https://adorousfashion.store/#logo',
        url: 'https://adorousfashion.store/images/logo/logo-monogram.png',
        contentUrl: 'https://adorousfashion.store/images/logo/logo-monogram.png',
        caption: 'Adorous Fashion Atelier Monogram',
      },
      image: {
        '@type': 'ImageObject',
        '@id': 'https://adorousfashion.store/#hero-image',
        url: 'https://adorousfashion.store/images/hero/hero-still-life.jpg',
        caption: 'Adorous Fashion Luxury Still Life Jewellery Collection',
      },
      description: 'Curated boutique luxury accessories and jewelry suites in Bangladesh. Handcrafted Pakistani bridal suites, velvet churi bangles, ladies satchel bags, and crystal sets with Cash on Delivery nationwide.',
      telephone: '+8801577731381',
      email: 'support@adorousfashion.store',
      priceRange: '৳৳',
      currenciesAccepted: 'BDT',
      paymentAccepted: ['Cash on Delivery', 'bKash', 'Nagad', 'Visa', 'Mastercard'],
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Rajshahi',
        addressRegion: 'Rajshahi Division',
        addressCountry: 'BD',
      },
      contactPoint: [
        {
          '@type': 'ContactPoint',
          telephone: '+8801577731381',
          contactType: 'customer service',
          email: 'support@adorousfashion.store',
          areaServed: 'BD',
          availableLanguage: ['English', 'Bengali'],
        },
      ],
      sameAs: [
        'https://www.facebook.com/adorousfashion',
        'https://www.instagram.com/adorousfashion',
        'https://wa.me/8801577731381',
        'https://tiktok.com/@adorousfashion',
      ],
      hasMerchantReturnPolicy: {
        '@id': 'https://adorousfashion.store/#return-policy',
      },
    },
    {
      '@type': 'WebSite',
      '@id': 'https://adorousfashion.store/#website',
      url: 'https://adorousfashion.store',
      name: 'Adorous Fashion',
      description: 'Luxury South Asian Jewelry Sets, Velvet Churi, and Ladies Bags',
      publisher: {
        '@id': 'https://adorousfashion.store/#organization',
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: 'https://adorousfashion.store/shop?q={search_term_string}',
        },
        'query-input': 'required name=search_term_string',
      },
      inLanguage: 'en-BD',
    },
  ],
};
