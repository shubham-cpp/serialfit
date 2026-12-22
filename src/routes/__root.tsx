import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
  useMatch,
  useRouter,
} from '@tanstack/react-router';
import { useEffect, type MouseEvent } from 'react';
import { AppError } from '@/components/app-error';
import { ThemeSwitch } from '@/components/theme-switch';
import { ResetDemo } from '@/components/reset-demo';
import { NotFound } from '@/components/not-found';
import { DISCLAIMER } from '@/lib/disclaimer';
import { pageTitle } from '@/lib/page-title';
import { deskWidthClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

export type RouterContext = { queryClient: QueryClient };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
  // Only for the layout itself: an error in a page stays inside the layout (see router.ts).
  errorComponent: AppError,
  // Child routes set their own title. With no child match (or one that threw notFound), this is
  // the not-found page, which has no head() of its own.
  head: ({ matches }) => ({
    meta: [
      {
        title:
          matches.length === 1 || matches.some((match) => match.status === 'notFound')
            ? pageTitle('Page not found')
            : pageTitle(null),
      },
    ],
  }),
});

// The current page has a filled pill and darker text. Forced colours drop both, so it is underlined.
const navLinkClass =
  'block rounded-full px-2.5 py-1.5 sm:px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-lg:py-3 aria-[current=page]:bg-secondary aria-[current=page]:text-foreground forced-colors:aria-[current=page]:underline';

function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
  // Move focus without changing the URL, so the router does not see a new location.
  event.preventDefault();
  document.getElementById('main')?.focus();
}

/**
 * After a navigation to another page, move focus to its h1, so keyboard and screen reader users
 * start at the new content and hear its name. Not on first load (the skip link is the first stop
 * then), and not when only the search params change (filters must keep their focus).
 */
function useFocusHeadingOnNavigate() {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe('onRendered', (event) => {
        if (!event.fromLocation || !event.pathChanged) return;
        const heading = document.querySelector<HTMLElement>('#main h1');
        if (!heading) return;
        heading.tabIndex = -1;
        // The router has set the scroll already: top for a new page, the old place on Back.
        heading.focus({ preventScroll: true });
      }),
    [router],
  );
}

/** A serial range with a mark on it: the timeline, as small as it goes. */
function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5">
      <rect width="20" height="20" rx="6" className="fill-foreground" />
      <path
        d="M4.5 12.5h11"
        className="stroke-background/50"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M11.5 6v8" className="stroke-background" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function RootLayout() {
  useFocusHeadingOnNavigate();
  const onDesk = useMatch({ from: '/desk', shouldThrow: false }) !== undefined;
  const width = onDesk ? deskWidthClass : 'max-w-6xl';

  return (
    <div className="flex min-h-dvh flex-col">
      <HeadContent />
      <a
        href="#main"
        onClick={skipToMain}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring"
      >
        Skip to content
      </a>
      <header className="border-b bg-card">
        {/* All of it wraps: wide fonts and wider text spacing do not fit a narrow screen. */}
        <div
          className={cn(
            'mx-auto flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-4 max-lg:py-1.5 sm:px-6',
            width,
          )}
        >
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-4">
            {/* Plain text: "Fit check" is the home link, so only one link is marked current. */}
            <span className="flex items-center gap-2 text-[0.9375rem] font-semibold tracking-tight">
              <Mark />
              <span className="max-sm:sr-only">SerialFit</span>
            </span>
            <nav aria-label="Main">
              <ul className="flex flex-wrap items-center gap-0.5 sm:gap-1">
                <li>
                  <Link
                    to="/"
                    className={navLinkClass}
                    activeOptions={{ exact: true, includeSearch: false }}
                  >
                    Fit check
                  </Link>
                </li>
                <li>
                  <Link to="/desk" className={navLinkClass}>
                    Desk
                  </Link>
                </li>
                <li>
                  <Link to="/about" className={navLinkClass}>
                    About
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <ResetDemo />
            <ThemeSwitch />
          </div>
        </div>
      </header>
      {/* Bare on purpose: each page sets its own width, so the desk can use the full screen. */}
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Outlet />
      </main>
      <footer className="border-t">
        <p className={cn('mx-auto px-4 py-5 text-xs sm:px-6 text-muted-foreground', width)}>
          {DISCLAIMER}
        </p>
      </footer>
    </div>
  );
}
