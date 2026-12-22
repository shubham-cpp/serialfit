import { useQuery } from '@tanstack/react-query';
import { previewQuery } from '@/api-client/queries';
import type { OutcomeView } from '@/api-client/types';
import type { Fix } from '@/core/client';
import { useDebounced } from '@/lib/use-debounced';

export const PREVIEW_DELAY_MS = 250;

export type Preview = Readonly<{
  /** What the staged fixes do, or null when that is not known. */
  outcome: OutcomeView | null;
  /** The outcome is missing or belongs to an earlier list: the server is being asked. */
  checking: boolean;
  error: Error | null;
}>;

/**
 * What saving the staged fixes would change. A preview costs the server about 3 ms per fix, so it
 * waits until the list has been still for a moment; a newer list aborts the request before it.
 *
 * Nothing is asked while a write runs. The browser has the cookie of a save before the page hears
 * that it is done: a preview sent in between would ask about fixes that are saved, and get a 409.
 */
export function usePreview(staged: readonly Fix[], writing: boolean): Preview {
  const settled = useDebounced(staged, PREVIEW_DELAY_MS);
  const some = staged.length > 0;
  const { data, error, isPending, isFetching, isPlaceholderData } = useQuery({
    ...previewQuery(settled),
    enabled: some && settled === staged && !writing,
  });
  const current = settled === staged;
  const checking = some && (!current || isPending || isFetching || isPlaceholderData);
  return {
    outcome: some && !(current && error) ? (data?.outcome ?? null) : null,
    checking,
    error: some && current && !isFetching ? error : null,
  };
}
