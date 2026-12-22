import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { App } from '@/app';
import { makeRouter } from '@/router';

/** No retries, so error states show at once instead of after the retry delay. */
export function makeTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });
}

/** Renders the whole app at `path` and waits for the page heading. */
export async function renderApp(path: string) {
  const queryClient = makeTestQueryClient();
  const router = makeRouter(queryClient, createMemoryHistory({ initialEntries: [path] }));
  const result = render(<App queryClient={queryClient} router={router} />);
  await screen.findByRole('heading', { level: 1 });
  return { ...result, queryClient, router };
}
