const RELOAD_STATE_KEY = 'adorous_stale_build_reload_v2';
const RECOVERY_QUERY_PARAM = '_r';
const RELOAD_WINDOW_MS = 30_000;
const MAX_AUTO_RELOADS = 2;
const URL_GUARD_MS = 12_000;

interface ReloadState {
  count: number;
  lastTs: number;
}

function extractErrorFields(error: unknown): { name: string; message: string; digest: string } {
  if (!error || typeof error !== 'object') {
    return {
      name: '',
      message: typeof error === 'string' ? error : '',
      digest: '',
    };
  }
  const err = error as { name?: unknown; message?: unknown; digest?: unknown };
  return {
    name: typeof err.name === 'string' ? err.name : '',
    message: typeof err.message === 'string' ? err.message : '',
    digest: typeof err.digest === 'string' ? err.digest : '',
  };
}

/**
 * Returns true when an error indicates a stale client bundle or deployment mismatch
 * (e.g. ChunkLoadError, dynamic import 404, HTML returned for JS chunk, or Server Action ID mismatch).
 */
export function isStaleBuildError(error: unknown): boolean {
  const { name, message } = extractErrorFields(error);
  if (!name && !message) return false;

  if (name === 'ChunkLoadError') return true;

  return (
    /loading (css )?chunk\b/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    /importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /failed to find server action/i.test(message) ||
    /unexpected token\s*['"]?</i.test(message) ||
    /cannot read properties of undefined \(reading ['"]call['"]\)/i.test(message) ||
    /undefined is not an object \(evaluating ['"].*\.call['"]\)/i.test(message)
  );
}

/**
 * Returns true when an error indicates a transient mobile network / RSC stream interruption
 * (common on iOS Safari tab backgrounding, spotty 4G, or Hostinger Node.js restart).
 */
export function isTransientNetworkError(error: unknown): boolean {
  const { name, message } = extractErrorFields(error);
  if (!name && !message) return false;

  return (
    /^load failed$/i.test(message.trim()) ||
    /failed to fetch rsc payload/i.test(message) ||
    /connection closed/i.test(message) ||
    /an unexpected response was received from the server/i.test(message) ||
    /networkerror when attempting to fetch resource/i.test(message) ||
    /the network connection was lost/i.test(message)
  );
}

/**
 * Returns true when a cache-busting full reload is the safest automatic recovery path.
 */
export function isRecoverableClientError(error: unknown): boolean {
  return isStaleBuildError(error) || isTransientNetworkError(error);
}

export interface ErrorPresentation {
  badge: string;
  title: string;
  description: string;
  retryLabel: string;
  diagnosticCode: string;
  shouldHardReload: boolean;
}

/**
 * Computes accurate luxury user-facing copy and non-sensitive diagnostic code
 * so client-side/stale-build errors are never mislabelled as HTTP 500 server failures.
 */
export function getErrorPresentation(error: unknown): ErrorPresentation {
  const { name, digest } = extractErrorFields(error);

  if (digest) {
    return {
      badge: 'Status Code 500 · Atelier Pause',
      title: 'An Unforeseen Interruption',
      description:
        'We encountered an unexpected moment during processing. Our atelier catalog and client desk remain fully secure.',
      retryLabel: 'Try Again',
      diagnosticCode: `Ref: ${digest}`,
      shouldHardReload: false,
    };
  }

  if (isStaleBuildError(error)) {
    return {
      badge: 'Atelier Update · Refreshing Session',
      title: 'Refreshing Your Boutique View',
      description:
        'A fresh storefront update was just published. Refreshing this page loads the latest experience while keeping your bag intact.',
      retryLabel: 'Refresh Page',
      diagnosticCode: 'Code: CHUNK_STALE',
      shouldHardReload: true,
    };
  }

  if (isTransientNetworkError(error)) {
    return {
      badge: 'Connection Pause · Atelier Desk',
      title: 'A Brief Connection Interruption',
      description:
        'Your network connection paused while loading this page. Your shopping bag and details remain safely preserved.',
      retryLabel: 'Reload Page',
      diagnosticCode: 'Code: NET_PAUSE',
      shouldHardReload: true,
    };
  }

  const cleanName = name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 24);
  return {
    badge: 'Atelier Pause · Temporary Interruption',
    title: 'An Unforeseen Interruption',
    description:
      'We encountered an unexpected moment on this view. Your atelier bag and client desk remain fully secure.',
    retryLabel: 'Try Again',
    diagnosticCode: cleanName ? `Code: CLIENT_${cleanName.toUpperCase()}` : 'Code: CLIENT_ERR',
    shouldHardReload: false,
  };
}

/**
 * Builds a cache-busting URL (`_r=<ts>`) so LiteSpeed/Cloudflare/iOS Safari HTTP caches
 * cannot return stale HTML referencing deleted chunk hashes on recovery reload.
 */
export function cacheBustingReload(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set(RECOVERY_QUERY_PARAM, String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

/**
 * Strips the transient `?_r=` recovery query parameter after the page loads cleanly.
 */
export function cleanupRecoveryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has(RECOVERY_QUERY_PARAM)) {
      url.searchParams.delete(RECOVERY_QUERY_PARAM);
      const clean = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', clean || '/');
    }
  } catch {
    // Ignore history API restrictions
  }
}

function wasRecentlyReloadedByUrl(now: number): boolean {
  try {
    const url = new URL(window.location.href);
    const paramTs = Number(url.searchParams.get(RECOVERY_QUERY_PARAM) || '0');
    return Number.isFinite(paramTs) && paramTs > 0 && now - paramTs < URL_GUARD_MS;
  } catch {
    return false;
  }
}

/**
 * Performs a bounded, cache-busting full reload when a stale deployment bundle
 * or transient mobile network/RSC interruption occurs.
 * Protected against reload loops via both sessionStorage (up to 2 attempts per 30s)
 * and a URL timestamp fallback (works even in Safari Private Mode).
 */
export function tryRecoverStaleBuild(error: unknown): boolean {
  if (typeof window === 'undefined' || !isRecoverableClientError(error)) {
    return false;
  }

  const now = Date.now();
  if (wasRecentlyReloadedByUrl(now)) {
    return false;
  }

  try {
    const raw = window.sessionStorage.getItem(RELOAD_STATE_KEY);
    let state: ReloadState = { count: 0, lastTs: 0 };
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReloadState>;
      if (
        typeof parsed.lastTs === 'number' &&
        typeof parsed.count === 'number' &&
        now - parsed.lastTs < RELOAD_WINDOW_MS
      ) {
        state = { count: parsed.count, lastTs: parsed.lastTs };
      }
    }

    if (state.count >= MAX_AUTO_RELOADS) {
      return false;
    }

    const nextState: ReloadState = { count: state.count + 1, lastTs: now };
    window.sessionStorage.setItem(RELOAD_STATE_KEY, JSON.stringify(nextState));
    cacheBustingReload();
    return true;
  } catch {
    // Safari Private Mode / blocked sessionStorage: allow a single URL-guarded reload
    // (wasRecentlyReloadedByUrl prevents loops on the reloaded document).
    cacheBustingReload();
    return true;
  }
}

/**
 * Forces a full document navigation to the homepage so stale JS bundles are cleared.
 */
export function hardNavigateHome(): void {
  if (typeof window === 'undefined') return;
  window.location.href = `${window.location.origin}/`;
}

/**
 * Sends a fire-and-forget sanitized diagnostic report to `/api/client-error`
 * so mobile Safari / client-side errors appear in server logs without leaking PII.
 */
export function reportClientError(
  error: unknown,
  boundary: 'route' | 'global' | 'window',
  extra?: { buildId?: string }
): void {
  if (typeof window === 'undefined') return;

  try {
    const { name, message, digest } = extractErrorFields(error);
    const payload = JSON.stringify({
      boundary,
      name: name.slice(0, 80),
      message: message.slice(0, 300),
      digest: digest.slice(0, 80),
      pathname: (window.location.pathname || '/').slice(0, 200),
      buildId: (extra?.buildId || '').slice(0, 64),
      staleBuild: isStaleBuildError(error),
      transientNetwork: isTransientNetworkError(error),
      ts: new Date().toISOString(),
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/client-error', blob);
      if (sent) return;
    }

    fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never throw
  }
}
