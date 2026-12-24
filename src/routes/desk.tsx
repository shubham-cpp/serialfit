import { createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import * as z from 'zod/mini';
import { issueQuery, issuesQuery } from '@/api-client/queries';
import { ID_PATTERN } from '@/core/client';
import { DeskLoading, DeskPage } from '@/features/desk/desk-page';
import { pageTitle } from '@/lib/page-title';

const loadDesk = () => import('@/features/desk/desk-app');
const DeskApp = lazy(loadDesk);

/** The open issue and the queue's kind filter. Values that are not valid are dropped. */
const DeskSearchSchema = z.object({
  issue: z.catch(z.optional(z.string().check(z.regex(ID_PATTERN))), undefined),
  kind: z.catch(
    z.optional(z.enum(['overlap', 'gap', 'broken-chain', 'duplicate-model'])),
    undefined,
  ),
});
type DeskSearch = Partial<z.infer<typeof DeskSearchSchema>>;

export const Route = createFileRoute('/desk')({
  component: DeskRoute,
  validateSearch: (raw: Record<string, unknown>): DeskSearch => DeskSearchSchema.parse(raw),
  head: () => ({ meta: [{ title: pageTitle('Fitment desk') }] }),
  // Starts the desk's code and its requests side by side, on hover too. It does not wait for them, and it only
  // fills an empty cache: the desk shows failures, and it knows when old data must be asked for
  // again. The search is read from the location and not from `loaderDeps`, which would make every
  // problem a page load of its own.
  loader: ({ context: { queryClient }, location }) => {
    const { issue } = DeskSearchSchema.parse(location.search);
    const ignore = () => undefined;
    void loadDesk().catch(ignore);
    void queryClient.query({ ...issuesQuery(), staleTime: 'static' }).catch(ignore);
    if (issue !== undefined) {
      void queryClient.query({ ...issueQuery(issue), staleTime: 'static' }).catch(ignore);
    }
  },
});

/** The heading is in the main bundle and stays: only what is below it waits for the desk's code. */
function DeskRoute() {
  const { kind, issue } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <DeskPage>
      <Suspense fallback={<DeskLoading />}>
        <DeskApp
          kind={kind ?? null}
          issueId={issue ?? null}
          onKind={(next) => {
            void navigate({
              search: (current) => ({ ...current, kind: next ?? undefined }),
              resetScroll: false,
            });
          }}
        />
      </Suspense>
    </DeskPage>
  );
}
