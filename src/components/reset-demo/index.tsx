import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RotateCcwIcon } from 'lucide-react';
import { lazy, useRef, useState } from 'react';
import { refreshSandbox, resetSandbox, SANDBOX_WRITE } from '@/api-client/queries';
import { LazyDialog } from '@/components/lazy-dialog';
import { Button } from '@/components/ui/button';
import { clearSession } from '@/lib/desk-storage';

// The header is on every page, so the dialog code must not be in the first load.
const ResetDialog = lazy(() => import('./reset-dialog'));

/** "Reset demo data" in the header: asks first, then clears the visitor's saved fixes. */
export function ResetDemo() {
  const [open, setOpen] = useState(false);
  // Keeps the dialog mounted after the first open, so its closing animation and message run.
  const [wanted, setWanted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Here and not in the dialog: that keeps `useMutation` in the main bundle. In a file of its own it
  // was the desk's sixth, and a browser opens six connections, so the desk's requests had to wait.
  const queryClient = useQueryClient();
  const reset = useMutation({
    ...SANDBOX_WRITE,
    mutationFn: resetSandbox,
    onSuccess: () => {
      // The drafts were made against data that is gone now.
      clearSession();
    },
    onSettled: () => {
      refreshSandbox(queryClient);
    },
  });
  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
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
        <LazyDialog>
          <ResetDialog open={open} onOpenChange={setOpen} triggerRef={buttonRef} reset={reset} />
        </LazyDialog>
      ) : null}
    </>
  );
}
