import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import type { makeRouter } from '@/router';

/** Loaded only in development, see main.tsx. */
export default function Devtools({ router }: { router: ReturnType<typeof makeRouter> }) {
  return (
    <>
      <TanStackRouterDevtools router={router} position="bottom-left" />
      <ReactQueryDevtools buttonPosition="bottom-right" />
    </>
  );
}
