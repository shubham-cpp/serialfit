import type { Decorator } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** Gives a story a Query cache, filled by `seed`. Nothing is fetched for what is in it. */
export const withQuery =
  (seed: (client: QueryClient) => void = () => undefined): Decorator =>
  (Story) => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    seed(client);
    return (
      <QueryClientProvider client={client}>
        <Story />
      </QueryClientProvider>
    );
  };
