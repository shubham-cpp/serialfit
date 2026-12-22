import type { Decorator } from '@storybook/react-vite';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';

/** Gives a story's links a router. They render real addresses and lead nowhere. */
export const withRouter: Decorator = (Story) => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Story />, notFoundComponent: () => <Story /> }),
    history: createMemoryHistory({ initialEntries: ['/?model=bv-varde25&serial=31000'] }),
  });
  return <RouterProvider router={router} />;
};
