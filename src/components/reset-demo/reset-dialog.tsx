import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type RefObject } from 'react';
import { refreshSandbox, resetSandbox, SANDBOX_WRITE } from '@/api-client/queries';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { clearSession } from '@/lib/desk-storage';

type ResetDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets the focus back on close: it sits outside this lazy chunk, so Radix cannot know it. */
  triggerRef: RefObject<HTMLButtonElement | null>;
};

export default function ResetDialog({ open, onOpenChange, triggerRef }: ResetDialogProps) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  // A ref: the dialog closes before the mutation itself says that it succeeded.
  const isDone = useRef(false);
  const reset = useMutation({
    ...SANDBOX_WRITE,
    mutationFn: resetSandbox,
    onSuccess: () => {
      // The drafts were made against data that is gone now.
      clearSession();
      isDone.current = true;
      onOpenChange(false);
    },
    onSettled: () => {
      refreshSandbox(queryClient);
    },
  });
  return (
    <>
      {/* Outside the dialog, so it can speak after the dialog is closed. While the dialog is open, this
          is hidden from screen readers with the rest of the page, so the text comes after that. */}
      <p role="status" className="sr-only">
        {message}
      </p>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          // Not while the reset runs: its result would have nowhere to show.
          if (reset.isPending) return;
          if (!next) reset.reset();
          onOpenChange(next);
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
            if (isDone.current) setMessage('The demo data is reset.');
            isDone.current = false;
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Reset demo data?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the fixes you saved and staged, and brings every problem back. Only your
              own copy of the data changes. You cannot undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div role="alert" className="text-sm font-medium text-destructive empty:hidden">
            {reset.error ? reset.error.message : null}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my fixes</AlertDialogCancel>
            {/* Not Radix's Action, which closes at once: the dialog waits for the answer. */}
            <Button
              aria-disabled={reset.isPending}
              onClick={() => {
                if (reset.isPending) return;
                // Empty first, so a second reset is a change too and is announced again.
                setMessage('');
                reset.mutate();
              }}
            >
              {reset.isPending ? 'Resetting' : 'Reset'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
