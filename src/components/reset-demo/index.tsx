import { CatchBoundary } from '@tanstack/react-router';
import { RotateCcwIcon } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

// The header is on every page, so the dialog code (about 16 kB) must not be in the first load.
const ResetDialog = lazy(() => import('./reset-dialog'));

/** "Reset demo data" in the header: asks first, then clears the visitor's saved fixes. */
export function ResetDemo() {
  const [open, setOpen] = useState(false);
  // Keeps the dialog mounted after the first open, so its closing animation and message run.
  const [wanted, setWanted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={buttonRef}
        variant="outline"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setWanted(true);
          setOpen(true);
        }}
      >
        <RotateCcwIcon aria-hidden="true" />
        <span className="max-sm:sr-only">Reset demo data</span>
      </Button>
      {wanted ? (
        // Without a connection the dialog cannot load. The page under it must stay.
        <CatchBoundary
          getResetKey={() => 'reset-demo'}
          errorComponent={() => (
            <p role="alert" className="text-xs font-medium text-destructive">
              Did not load. Reload the page.
            </p>
          )}
        >
          <Suspense fallback={null}>
            <ResetDialog open={open} onOpenChange={setOpen} triggerRef={buttonRef} />
          </Suspense>
        </CatchBoundary>
      ) : null}
    </>
  );
}
