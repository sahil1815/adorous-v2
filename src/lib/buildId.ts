import fs from 'fs';
import path from 'path';

let cachedBuildId: string | null = null;

/**
 * Returns the active Next.js production build ID from `.next/BUILD_ID`
 * (cached per Node.js process). Falls back to env or 'development'.
 */
export function getServerBuildId(): string {
  if (cachedBuildId) return cachedBuildId;

  const envId = (process.env.NEXT_BUILD_ID || process.env.VERCEL_GIT_COMMIT_SHA || '').trim();
  if (envId) {
    cachedBuildId = envId;
    return cachedBuildId;
  }

  try {
    const buildIdPath = path.join(process.cwd(), '.next', 'BUILD_ID');
    if (fs.existsSync(buildIdPath)) {
      const id = fs.readFileSync(buildIdPath, 'utf8').trim();
      if (id) {
        cachedBuildId = id;
        return cachedBuildId;
      }
    }
  } catch {
    // Non-fatal fallback
  }

  cachedBuildId = process.env.NODE_ENV === 'production' ? 'prod-unknown' : 'dev';
  return cachedBuildId;
}
