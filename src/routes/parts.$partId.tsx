import { createFileRoute, notFound, redirect } from '@tanstack/react-router';
import { ApiError } from '@/api-client/client';
import { partQuery, queryKeys } from '@/api-client/queries';
import { BackLink } from '@/components/back-link';
import { parsePartSearch } from '@/features/fit-check/search';
import { PartSkeleton } from '@/features/part-answer/part-skeleton';
import { pageTitle } from '@/lib/page-title';

/**
 * The part page keeps every search param of the Fit check, so its way back restores the filters.
 *
 * A loader helps here, unlike on the Fit check. Hovering a part link preloads its answer and this
 * page's chunk side by side; the page renders with its data, so the focus moves to a real heading;
 * and a part that does not exist becomes the not-found page before anything is drawn. The loader
 * only fills the Query cache: the page reads the query, so a later save can still refresh it.
 */
export const Route = createFileRoute('/parts/$partId')({
  validateSearch: parsePartSearch,
  loaderDeps: ({ search: { model, serial, position } }) => ({ model, serial, position }),
  loader: async ({
    context: { queryClient },
    params: { partId },
    deps: { model, serial, position },
  }) => {
    // The page explains that it needs a machine.
    if (model === undefined || serial === undefined) return null;
    const data = await queryClient
      // Cached data of any age will do: the page refetches it if it is stale. This is what
      // `ensureQueryData` did before Query deprecated it.
      .query({ ...partQuery(partId, model, String(serial), position ?? null), staleTime: 'static' })
      .catch((error: unknown) => {
        const badPart =
          error instanceof ApiError &&
          (error.code === 'unknown-part' || error.fields?.id !== undefined);
        // The router's own signal is a plain object, not an Error.
        throw badPart ? notFound() : error;
      });
    // A merged machine, or a serial with its prefix: give the URL its one spelling, and the cache
    // the same answer under it, so nothing loads twice.
    if (data.model.id !== model || data.serial !== serial) {
      queryClient.setQueryData(
        queryKeys.part(partId, data.model.id, String(data.serial), position ?? null),
        data,
      );
      // oxlint-disable-next-line typescript/only-throw-error -- how a loader redirects
      throw redirect({
        to: '/parts/$partId',
        params: { partId },
        search: (current) => ({ ...current, model: data.model.id, serial: data.serial }),
        replace: true,
      });
    }
    return { partNumber: data.part.partNumber, machine: `${data.model.make} ${data.model.name}` };
  },
  head: ({ loaderData, match }) => {
    const title = loaderData
      ? `${loaderData.partNumber} on ${loaderData.machine}`
      : match.status === 'notFound'
        ? 'Part not found'
        : match.status === 'error'
          ? 'No answer for this part'
          : null;
    return title === null ? {} : { meta: [{ title: pageTitle(title) }] };
  },
  notFoundComponent: PartNotFound,
  // Here and not in the lazy file: it shows while that file is still loading.
  pendingComponent: PartSkeleton,
  pendingMs: 200,
});

function PartNotFound() {
  return (
    <section className="mx-auto w-full max-w-6xl space-y-3 px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-title">Part not found</h1>
      <p className="text-sm text-muted-foreground">This part is not in the catalogue.</p>
      <BackLink>Go to the fit check</BackLink>
    </section>
  );
}
