const ALLOWED_REMOTE_HOSTS = new Set([
  'ik.imagekit.io',
  'imagekit.io',
  'res.cloudinary.com',
  'cdn.shopify.com',
  'i.imgur.com',
  'images.unsplash.com',
  'lh3.googleusercontent.com',
]);

/**
 * Returns true if the image source can be safely served through next/image
 * (relative local path or one of the remotePatterns configured in next.config.mjs).
 */
export function canUseNextImage(src?: string | null): boolean {
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) {
    return false;
  }
  if (src.startsWith('/')) {
    return true;
  }
  try {
    const { protocol, hostname } = new URL(src);
    if (protocol !== 'https:') return false;
    const host = hostname.toLowerCase();
    return ALLOWED_REMOTE_HOSTS.has(host) || host.endsWith('.supabase.co');
  } catch {
    return false;
  }
}
