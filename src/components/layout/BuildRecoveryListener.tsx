'use client';

import { useEffect, useRef } from 'react';
import {
  isStaleBuildError,
  tryRecoverStaleBuild,
  cleanupRecoveryParam,
  cacheBustingReload,
  reportClientError,
} from '@/lib/chunkRecovery';

interface BuildRecoveryListenerProps {
  initialBuildId?: string;
}

const RESUME_CHECK_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes backgrounded

/**
 * Global client-side watchdog for stale deployments and iOS Safari bfcache restores.
 * 1. Cleans up any transient `?_r=` recovery param after a successful reload.
 * 2. Intercepts unmounted script/chunk 404s and unhandled ChunkLoadError rejections.
 * 3. Checks `/api/health/version` on bfcache restore (`pageshow`) or long background resume;
 *    if a newer deployment is live, refreshes safely (avoiding disrupting active checkout/admin forms).
 */
export default function BuildRecoveryListener({ initialBuildId }: BuildRecoveryListenerProps) {
  const knownBuildIdRef = useRef<string | null>(
    initialBuildId && initialBuildId !== 'dev' && initialBuildId !== 'prod-unknown'
      ? initialBuildId
      : null
  );
  const hiddenAtRef = useRef<number | null>(null);
  const checkingVersionRef = useRef(false);

  useEffect(() => {
    cleanupRecoveryParam();

    const isFormProtectedRoute = () => {
      const p = window.location.pathname || '';
      return p.startsWith('/checkout') || p.startsWith('/admin');
    };

    const checkServerBuildVersion = async (forceReloadIfChanged: boolean) => {
      if (checkingVersionRef.current) return;
      checkingVersionRef.current = true;
      try {
        const res = await fetch('/api/health/version', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        const liveId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
        if (!liveId || liveId === 'dev' || liveId === 'prod-unknown') return;

        if (!knownBuildIdRef.current) {
          knownBuildIdRef.current = liveId;
          return;
        }

        if (liveId !== knownBuildIdRef.current) {
          knownBuildIdRef.current = liveId;
          if (forceReloadIfChanged && !isFormProtectedRoute()) {
            cacheBustingReload();
          }
        }
      } catch {
        // Offline or transient failure — ignore silently
      } finally {
        checkingVersionRef.current = false;
      }
    };

    // Establish baseline build ID if not embedded during SSR
    if (!knownBuildIdRef.current) {
      checkServerBuildVersion(false);
    }

    const handleWindowError = (event: Event) => {
      // Capture-phase resource error: <script src="/_next/static/chunks/..."> or <link> 404
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
        const src =
          (target as HTMLScriptElement).src ||
          (target as HTMLLinkElement).href ||
          '';
        if (src.includes('/_next/static/chunks/')) {
          const err = new Error(`Loading chunk failed: ${src.split('/').pop() || 'unknown'}`);
          err.name = 'ChunkLoadError';
          reportClientError(err, 'window', { buildId: knownBuildIdRef.current || undefined });
          tryRecoverStaleBuild(err);
          return;
        }
      }

      const errorEvent = event as ErrorEvent;
      if (errorEvent?.error && isStaleBuildError(errorEvent.error)) {
        reportClientError(errorEvent.error, 'window', { buildId: knownBuildIdRef.current || undefined });
        tryRecoverStaleBuild(errorEvent.error);
      }
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isStaleBuildError(event.reason)) {
        reportClientError(event.reason, 'window', { buildId: knownBuildIdRef.current || undefined });
        tryRecoverStaleBuild(event.reason);
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      // iOS Safari bfcache restore: verify deployment didn't change while tab was frozen
      if (event.persisted) {
        checkServerBuildVersion(true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const hiddenDuration = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        if (hiddenDuration >= RESUME_CHECK_THRESHOLD_MS) {
          checkServerBuildVersion(true);
        }
      }
    };

    window.addEventListener('error', handleWindowError, true);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('error', handleWindowError, true);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return null;
}
