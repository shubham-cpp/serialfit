import type { UseMutationResult } from '@tanstack/react-query';
import { useState, type RefObject } from 'react';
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

type ResetDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets the focus back on close. Safari does not focus a pressed button, so Base UI cannot know it. */
  triggerRef: RefObject<HTMLButtonElement | null>;
  reset: UseMutationResult<unknown, Error, void>;
};

export default function ResetDialog({ open, onOpenChange, triggerRef, reset }: ResetDialogProps) {
  const [message, setMessage] = useState('');
  return (
    <>
      {/* It speaks once the dialog is closed: until then the page, and this, is hidden. */}
      <p role="status" className="sr-only">
        {message}
      </p>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          // Not while the reset runs: its result would have nowhere to show.
          if (!reset.isPending) onOpenChange(next);
        }}
        onOpenChangeComplete={(isOpen) => {
          if (isOpen) return;
          if (reset.isSuccess) setMessage('The demo data is reset.');
          reset.reset();
        }}
      >
        <AlertDialogContent finalFocus={triggerRef}>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset demo data?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the fixes you saved and staged, and brings every problem back. Only your
              own copy of the data changes. You cannot undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div role="alert" className="font-medium text-destructive empty:hidden">
            {reset.error?.message}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my fixes</AlertDialogCancel>
            <Button
              aria-disabled={reset.isPending}
              onClick={() => {
                if (reset.isPending) return;
                // Empty first, so a second reset is a change too and is announced again.
                setMessage('');
                reset.mutate(undefined, {
                  onSuccess: () => {
                    onOpenChange(false);
                  },
                });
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
