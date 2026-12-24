import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app';
import { startMonitoring } from '@/lib/monitoring';
import { syncBrowserBar } from '@/lib/theme';
import { makeQueryClient, makeRouter } from '@/router';
import './index.css';

syncBrowserBar();

const queryClient = makeQueryClient();
const router = makeRouter(queryClient);

// The only place that reads import.meta.env (see CLAUDE.md). Vite drops this branch from
// production builds, so the devtools never ship.
const Devtools = import.meta.env.DEV ? lazy(() => import('@/devtools')) : null;

// Unset, as in most builds, the Sentry chunk is never asked for.
// SAFETY: Vite makes every VITE_ variable a string.
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const report = dsn ? startMonitoring(dsn) : null;

// index.html has a static title for clients without JavaScript (link previews). The router's
// HeadContent renders the real one, so drop the static one to keep a single <title>.
document.head.querySelector('title')?.remove();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(
  rootElement,
  // Only for errors that a boundary caught. React's own handler, which logs them, is replaced.
  report
    ? {
        onCaughtError: (error, info) => {
          // oxlint-disable-next-line no-console -- as React's own handler does
          console.error(error);
          void report(error, info);
        },
      }
    : {},
).render(
  <StrictMode>
    <App queryClient={queryClient} router={router}>
      {Devtools ? (
        <Suspense fallback={null}>
          <Devtools router={router} />
        </Suspense>
      ) : null}
    </App>
  </StrictMode>,
);
