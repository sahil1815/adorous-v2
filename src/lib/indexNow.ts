import { STORE_CONFIG } from '@/lib/storeConfig';

export const INDEXNOW_KEY =
  process.env.INDEXNOW_KEY?.trim() || '8f4c2a9e7b1d4063a5e8c2f19d3b7e40';

/**
 * Notifies IndexNow (Bing, Yandex, Seznam, Naver) about updated product,
 * category, or pricing URLs. Runs non-blockingly and only fires in production.
 */
export async function notifyIndexNow(pathsOrUrls: string[]): Promise<void> {
  if (process.env.NODE_ENV !== 'production') return;
  if (!pathsOrUrls || pathsOrUrls.length === 0) return;

  try {
    const siteUrl = STORE_CONFIG.siteUrl;
    const host = new URL(siteUrl).hostname;
    const urlList = Array.from(
      new Set(
        pathsOrUrls
          .filter(Boolean)
          .map((u) => (u.startsWith('http') ? u : `${siteUrl}${u.startsWith('/') ? '' : '/'}${u}`))
      )
    ).slice(0, 100);

    if (urlList.length === 0) return;

    await fetch('https://api.indexnow.org/IndexNow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host,
        key: INDEXNOW_KEY,
        keyLocation: `${siteUrl}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
    });
  } catch (err) {
    console.warn('[IndexNow] Notification skipped/failed:', err);
  }
}
