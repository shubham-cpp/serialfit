import { createFileRoute } from '@tanstack/react-router';
import * as z from 'zod/mini';
import { issueQuery, issuesQuery } from '@/api-client/queries';
import { ID_PATTERN } from '@/core/client';
import { DeskLoading } from '@/features/desk/desk-page';
import { pageTitle } from '@/lib/page-title';

/** The open issue and the queue's kind filter. Values that are not valid are dropped. */
const DeskSearchSchema = z.object({
  issue: z.catch(z.optional(z.string().check(z.regex(ID_PATTERN))), undefined),
  kind: z.catch(
    z.optional(z.enum(['overlap', 'gap', 'broken-chain', 'duplicate-model'])),
    undefined,
  ),
});
type DeskSearch = Partial<z.infer<typeof DeskSearchSchema>>;

// The critical part of the desk route stays in the main bundle; the page is in desk.lazy.tsx.
export const Route = createFileRoute('/desk')({
  validateSearch: (raw: Record<string, unknown>): DeskSearch => DeskSearchSchema.parse(raw),
  head: () => ({ meta: [{ title: pageTitle('Fitment desk') }] }),
  // Starts the requests next to the desk's code, not after it. It does not wait for them, and it only
  // fills an empty cache: the desk shows failures, and it knows when old data must be asked for
  // again. The search is read from the location and not from `loaderDeps`, which would make every
  // problem a page load of its own.
  loader: ({ context: { queryClient }, location }) => {
    const { issue } = DeskSearchSchema.parse(location.search);
    const ignore = () => undefined;
    void queryClient.query({ ...issuesQuery(), staleTime: 'static' }).catch(ignore);
    if (issue !== undefined)
      void queryClient.query({ ...issueQuery(issue), staleTime: 'static' }).catch(ignore);
  },
  // At once, and gone as soon as the desk is here.
  pendingComponent: DeskLoading,
  pendingMs: 0,
  pendingMinMs: 0,
});
