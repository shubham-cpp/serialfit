import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { CatchBoundary, RouterProvider } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { AppError } from '@/components/app-error';
import type { makeRouter } from '@/router';

type AppProps = {
  queryClient: QueryClient;
  router: ReturnType<typeof makeRouter>;
  children?: ReactNode;
};

/**
 * App-wide providers. The desk route adds its own Redux store. Tests use a memory history. The
 * router catches what breaks in a page (the header stays) and in the layout (see __root.tsx). The
 * boundary here is a last resort for what is outside the router (in production, next to nothing),
 * which would otherwise leave a blank page.
 */
export function App({ queryClient, router, children }: AppProps) {
  return (
    <CatchBoundary getResetKey={() => 'app'} errorComponent={AppError}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        {children}
      </QueryClientProvider>
    </CatchBoundary>
  );
}
