import { captureReactException, init } from '@sentry/react';

/**
 * Loaded only when a DSN is set (see monitoring.ts). Errors only: no traces and no session replay.
 * The SDK would let Sentry store the visitor's IP address, and would send whole URLs with the
 * machine's serial in them, so what it may collect is switched off here (sentry.test.ts checks what
 * leaves the page).
 */
export function start(dsn: string) {
  init({
    dsn,
    dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false },
  });
}

export { captureReactException };
