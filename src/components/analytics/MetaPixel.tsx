'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef, Suspense } from 'react';
import { setPixelId, pageview, getExternalId, updateAdvancedMatching } from '@/lib/fpixel';

function MetaPixelTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);

  useEffect(() => {
    // Ensure persistent external_id and country Advanced Matching are initialized client-side
    const eid = getExternalId();
    updateAdvancedMatching({ externalId: eid, country: 'bd' }).catch(() => {});
  }, []);

  useEffect(() => {
    // On initial mount, inline Script fires browser PageView with __AF_INITIAL_PV_ID__.
    // Wait briefly for the afterInteractive script & _fbp cookie, then mirror that exact
    // eventID to server CAPI once for clean deduplication.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        const initialEventId = (window as any).__AF_INITIAL_PV_ID__ as string | undefined;
        const hasFbp = typeof document !== 'undefined' && document.cookie.includes('_fbp=');
        if ((initialEventId && hasFbp) || attempts >= 12) {
          window.clearInterval(timer);
          if (initialEventId && !(window as any).__AF_INITIAL_PV_CAPI_SENT__) {
            (window as any).__AF_INITIAL_PV_CAPI_SENT__ = true;
            pageview(initialEventId);
          }
        }
      }, 120);
      return () => window.clearInterval(timer);
    }
    if (pathname) {
      pageview();
    }
  }, [pathname, searchParams]);

  return null;
}

interface MetaPixelProps {
  pixelId?: string;
}

export default function MetaPixel({ pixelId }: MetaPixelProps) {
  const activePixelId =
    pixelId ||
    process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID ||
    process.env.FACEBOOK_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    process.env.META_PIXEL_ID;

  useEffect(() => {
    if (activePixelId) {
      setPixelId(activePixelId);
    }
  }, [activePixelId]);

  if (!activePixelId) {
    return null;
  }

  return (
    <>
      <Script
        id="fb-pixel"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            (function(){
              var matchData = { country: 'bd' };
              try {
                var cached = localStorage.getItem('adorous_fb_match_v1');
                if (cached) {
                  var parsed = JSON.parse(cached);
                  if (parsed && typeof parsed === 'object') {
                    for (var k in parsed) {
                      if (parsed[k]) matchData[k] = parsed[k];
                    }
                  }
                }
                var eid = localStorage.getItem('adorous_fb_eid');
                if (!eid) {
                  eid = 'af_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11);
                  localStorage.setItem('adorous_fb_eid', eid);
                }
                if (!matchData.external_id) matchData.external_id = eid;
                var sec = window.location.protocol === 'https:' ? '; Secure' : '';
                document.cookie = '_af_eid=' + encodeURIComponent(eid) + '; path=/; max-age=31536000; SameSite=Lax' + sec;
              } catch (err) {}
              var pvId = 'pv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11);
              window.__AF_INITIAL_PV_ID__ = pvId;
              fbq('init', '${activePixelId}', matchData);
              fbq('track', 'PageView', {}, { eventID: pvId });
            })();
          `,
        }}
      />
      <Suspense fallback={null}>
        <MetaPixelTracker />
      </Suspense>
    </>
  );
}
