import { TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError, isRetryable } from '@/api-client/client';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';

type ErrorStateProps = {
  title: string;
  titleAs?: 'h1' | 'h2';
  error: unknown;
  onRetry: () => void;
  retryLabel?: string;
  /** Offered when a retry cannot help, e.g. an unknown machine. */
  action?: ReactNode;
  /** Replaces the error's own message. */
  children?: ReactNode;
};

/** A failed request in plain words. Retry shows only when trying again can change the answer. */
export function ErrorState({
  title,
  titleAs,
  error,
  onRetry,
  retryLabel = 'Try again',
  action,
  children,
}: ErrorStateProps) {
  return (
    <EmptyState
      Icon={TriangleAlertIcon}
      title={title}
      {...(titleAs ? { titleAs } : {})}
      action={
        isRetryable(error) ? (
          <Button variant="outline" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : (
          action
        )
      }
    >
      {children ?? (
        <p>{error instanceof ApiError ? error.message : 'Something went wrong on this page.'}</p>
      )}
    </EmptyState>
  );
}
