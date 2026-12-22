import { QueryClient } from '@tanstack/react-query';
import { createRouter, type RouterHistory } from '@tanstack/react-router';
import { isRetryable } from './api-client/client';
import { PageError } from './components/page-error';
import { routeTree } from './routeTree.gen';

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx (a bad serial, a fixed issue) will not change on a retry: show it at once.
        retry: (failures, error) => failures < 1 && isRetryable(error),
        // Offline, Query would pause a request without a word. Let it fail, so the page can say so.
        networkMode: 'always',
      },
      mutations: { networkMode: 'always' },
    },
  });
}

export function makeRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { queryClient },
    // Each preload is an API request: wait until the pointer rests, so a sweep down the list sends none.
    defaultPreload: 'intent',
    defaultPreloadDelay: 150,
    // Loaders use the Query cache, so the router does not cache loader data itself.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    // Inside the root layout, so the navigation stays when a page fails.
    defaultErrorComponent: PageError,
    ...(history ? { history } : {}),
  });
}

// Module augmentation needs an interface.
/* eslint-disable @typescript-eslint/consistent-type-definitions */
declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}
