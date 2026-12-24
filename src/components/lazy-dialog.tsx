import { CatchBoundary } from '@tanstack/react-router';
import { Suspense, type ReactNode } from 'react';

function LoadError() {
  return (
    <p role="alert" className="text-xs font-medium text-destructive">
      Did not load. Reload the page.
    </p>
  );
}

/** A `lazy()` dialog. Without a connection it cannot load: it says so, and the page under it stays. */
export function LazyDialog({ children }: { children: ReactNode }) {
  return (
    <CatchBoundary getResetKey={() => 'dialog'} errorComponent={LoadError}>
      <Suspense fallback={null}>{children}</Suspense>
    </CatchBoundary>
  );
}
