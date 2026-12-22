import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { issuesQuery, refreshSandbox, SANDBOX_WRITE, saveFixes } from '@/api-client/queries';
import type { FixesResponse, IssuesResponse } from '@/api-client/types';
import type { Fix } from '@/core/client';
import { FitCheckLink } from './fit-check-link';
import { saved } from './session';
import { useDeskDispatch } from './store';

/** Long enough to read it and reach its link. The staged fixes panel keeps the same link. */
const TOAST_MS = 10_000;
/** On a phone the toast covers the page, and the panel is in view. */
const PHONE_TOAST_MS = 5_000;
const WIDE_QUERY = '(min-width: 64rem)';

/** The queue as it will be once these issues are fixed. */
function withoutIssues(queue: IssuesResponse, ids: readonly string[]): IssuesResponse {
  const counts = { ...queue.counts };
  const issues = queue.issues.filter((issue) => {
    if (!ids.includes(issue.id)) return true;
    counts[issue.kind] -= 1;
    return false;
  });
  return { ...queue, issues, counts, total: issues.length };
}

/** The issues a save closed: its own, and any other problem that went away with them. */
export const fixedBy = (fixes: readonly Fix[], { outcome }: FixesResponse) => [
  ...new Set([...fixes.map((fix) => fix.issueId), ...outcome.resolvedIssueIds]),
];

/**
 * Saves staged fixes. Their issues leave the queue at once and come back if the server says no.
 * The server's answer then replaces the guess: a fix can also open new issues.
 */
export function useSaveFixes() {
  const queryClient = useQueryClient();
  const dispatch = useDeskDispatch();
  const { queryKey } = issuesQuery();

  return useMutation({
    ...SANDBOX_WRITE,
    mutationFn: (fixes: readonly Fix[]) => saveFixes(fixes),
    onMutate: async (fixes) => {
      // A queue still on its way would overwrite the guess.
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData(queryKey) ?? null;
      if (before) {
        const ids = fixes.map((fix) => fix.issueId);
        queryClient.setQueryData(queryKey, withoutIssues(before, ids));
      }
      return { before };
    },
    onError: (_error, _fixes, context) => {
      if (context?.before) queryClient.setQueryData(queryKey, context.before);
    },
    onSuccess: ({ outcome, fixTotal }, fixes) => {
      // They stop counting as staged now, so they must count as saved before the queue is back.
      queryClient.setQueryData(queryKey, (queue) => queue && { ...queue, fixTotal });
      dispatch(saved(fixes.map((fix) => fix.issueId)));
      const [sample] = outcome.samples;
      toast.success(outcome.message, {
        duration: window.matchMedia(WIDE_QUERY).matches ? TOAST_MS : PHONE_TOAST_MS,
        action: sample ? <FitCheckLink sample={sample}>See the answers</FitCheckLink> : null,
      });
    },
    onSettled: (result, _error, fixes) => {
      refreshSandbox(queryClient, result ? fixedBy(fixes, result) : []);
    },
  });
}
