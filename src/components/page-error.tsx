import { ApiError } from '@/api-client/client';
import { ErrorState } from './error-state';

export const PAGE_ERROR_TITLE = 'This page did not load';

/**
 * In place of a page that could not be shown, usually because a piece of the app did not load: no
 * connection, or a new version went live. The URL is already right, so a reload opens the page.
 * It never reloads by itself, because that could wipe a half-filled form.
 */
export function PageError({ error }: { error: unknown }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <ErrorState
        title={PAGE_ERROR_TITLE}
        titleAs="h1"
        error={error}
        retryLabel="Reload the page"
        onRetry={() => {
          window.location.reload();
        }}
      >
        {/* An API error says itself what to do. */}
        {error instanceof ApiError ? null : (
          <p>
            A part of the app failed or did not load. Check your connection, then reload the page.
          </p>
        )}
      </ErrorState>
    </div>
  );
}
