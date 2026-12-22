import type { ErrorInfo } from 'react';
import { isRetryable } from '@/api-client/client';

/** Resolves when the browser has nothing better to do. Safari cannot say so: a fixed wait there. */
const idle = () =>
  new Promise<void>((resolve) => {
    const done = () => {
      resolve();
    };
    if ('requestIdleCallback' in window) requestIdleCallback(done, { timeout: 10_000 });
    else setTimeout(done, 3000);
  });

/**
 * Loads Sentry in a chunk of its own once the browser is idle, so it does not compete with the first
 * page. Returns the reporter for errors that an error boundary caught, which waits for Sentry if it
 * must. Sentry hears about uncaught errors by itself, but only from when it is there. If it cannot
 * load, the app works on without it.
 */
export function startMonitoring(dsn: string) {
  const loading = idle()
    .then(() => import('./sentry'))
    .then(
      (sentry) => {
        sentry.start(dsn);
        return sentry;
      },
      () => null,
    );
  return async (error: unknown, info: ErrorInfo) => {
    // A 4xx is an answer to the visitor, such as a mistyped serial in a link. Nothing is broken.
    if (!isRetryable(error)) return;
    (await loading)?.captureReactException(error, info);
  };
}
