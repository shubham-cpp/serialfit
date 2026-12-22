import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

/** Renders one component that has links, without the app around it. */
export async function renderInRouter(node: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => node }),
    history: createMemoryHistory(),
  });
  // The app's router type is registered for the whole program; this one has no routes.
  const result = render(<RouterProvider router={router as never} />);
  await waitFor(() => {
    expect(result.container).not.toBeEmptyDOMElement();
  });
  return result;
}
