const RELOAD_STORAGE_KEY = 'adorous_stale_build_reload_ts';
const DEFAULT_COOLDOWN_MS = 15_000;

/**
 * Returns true when an error indicates a stale client bundle or deployment mismatch
 * (e.g. ChunkLoadError or Server Action ID mismatch after a fresh deploy).
 */
export function isStaleBuildError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  const err = error as { name?: unknown; message?: unknown };
  const name = typeof err.name === 'string' ? err.name : '';
  const message = typeof err.message === 'string' ? err.message : '';

  if (name === 'ChunkLoadError') return true;

  return (
    /loading (css )?chunk\b/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    /importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /failed to find server action/i.test(message)
  );
}

/**
 * Performs a one-time full page reload when a stale deployment bundle error occurs.
 * Guarded by sessionStorage with a cooldown so it can never enter a reload loop.
 */
export function tryRecoverStaleBuild(
  error: unknown,
  cooldownMs: number = DEFAULT_COOLDOWN_MS
): boolean {
  if (typeof window === 'undefined' || !isStaleBuildError(error)) {
    return false;
  }

  try {
    const now = Date.now();
    const lastAttempt = Number(window.sessionStorage.getItem(RELOAD_STORAGE_KEY) || '0');
    if (Number.isFinite(lastAttempt) && lastAttempt > 0 && now - lastAttempt < cooldownMs) {
      return false;
    }

    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    // If sessionStorage is unavailable (e.g. strict privacy mode), skip auto-reload to avoid loops.
    return false;
  }
}

/**
 * Forces a full document navigation to the homepage so stale JS bundles are cleared.
 */
export function hardNavigateHome(): void {
  if (typeof window === 'undefined') return;
  window.location.href = `${window.location.origin}/`;
}
