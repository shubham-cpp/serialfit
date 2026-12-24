import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useEffectEvent, useState } from 'react';
import { canonicalSerial, fitQuery } from '@/api-client/queries';
import type { FitResponse } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { count } from '@/lib/format';
import type { ChangeSearch } from './filter-fields';
import { ResultsSkeleton } from './results-skeleton';
import type { FitSearch } from './search';

const FitResults = lazy(() => import('./fit-results'));

type ResultsProps = {
  model: string;
  serial: number | string;
  search: FitSearch;
  onChange: ChangeSearch;
};

/**
 * Asks for the answers and says what came. This is in the main bundle, so the request starts next to
 * the code that draws the answers, and the heading stays while that code loads.
 */
export function Results({ model, serial, search, onChange }: ResultsProps) {
  const queryClient = useQueryClient();
  const { data, error, isPlaceholderData, refetch } = useQuery(
    fitQuery(model, String(serial), search),
  );

  // A merged record answers as the machine it was merged into, and "BFB-31000" as 31000. Give the
  // URL that one spelling, and the cache the same answer under it, so nothing loads twice.
  const canonicalise = useEffectEvent((answer: FitResponse) => {
    if (answer.model.id === model && answer.serial === serial) return;
    queryClient.setQueryData(
      fitQuery(answer.model.id, String(answer.serial), search).queryKey,
      answer,
    );
    onChange({ model: answer.model.id, serial: answer.serial }, { replace: true });
  });
  useEffect(() => {
    if (data) canonicalise(data);
  }, [data]);

  // A failed filter change has no data. The last answer for the same machine and serial keeps the
  // search box and the filters on screen, so the visitor can go on typing or undo the filter.
  const [last, setLast] = useState<FitResponse | null>(null);
  if (data && data !== last) setLast(data);
  const sameMachine =
    last?.model.id === model && String(last.serial) === canonicalSerial(String(serial));
  const view = data ?? (error && sameMachine ? last : null);

  return (
    <section aria-labelledby="results-title" className="space-y-4">
      <div className="space-y-0.5">
        <h2 id="results-title" className="text-heading">
          <DataText>{view ? `Parts for ${machineOf(view)}` : 'Parts'}</DataText>
        </h2>
        {/* Always mounted: a live region must exist before its text changes. */}
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {data ? countText(data) : error ? 'No parts to show.' : 'Loading parts.'}
        </p>
      </div>
      <Suspense fallback={<ResultsSkeleton />}>
        <FitResults
          view={view}
          stale={isPlaceholderData}
          error={data ? null : error}
          onRetry={() => void refetch()}
          search={search}
          onChange={onChange}
        />
      </Suspense>
    </section>
  );
}

export const machineOf = ({ model, serialText }: FitResponse) =>
  `${model.make} ${model.name} at ${serialText}`;

/**
 * "274 answers covering 232 parts." or "6 of 274 answers.", and the positions that have no part at
 * all. A part used on both sides of a machine has an answer for each.
 */
function countText({ items, total, openPositions }: FitResponse) {
  const open = items.filter((item) => item.partId === null).length;
  const shown = items.length - open;
  const answers = count(total - openPositions, 'answer');
  const parts = new Set(items.flatMap((item) => item.partId ?? [])).size;
  return (
    (shown < total - openPositions
      ? `${shown} of ${answers}.`
      : `${answers} covering ${count(parts, 'part')}.`) +
    (open > 0 ? ` ${count(open, 'position')} with no part.` : '')
  );
}
