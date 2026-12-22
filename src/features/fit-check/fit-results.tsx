import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleCheckIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/api-client/client';
import { canonicalSerial, fitQuery, queryKeys } from '@/api-client/queries';
import type { FitResponse } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { DeskLink } from '@/components/desk-link';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Button } from '@/components/ui/button';
import { count } from '@/lib/format';
import { useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';
import { CategoryField, type ChangeSearch } from './filter-fields';
import { groupByPosition } from './group';
import { ResultsCards } from './results-cards';
import { ResultsSkeleton } from './results-skeleton';
import { ResultsTable } from './results-table';
import { filtersOf, isFiltered, NO_FILTERS, toggleStatus, type FitSearch } from './search';
import { SearchBox } from './search-box';
import { ExampleLink } from './start-state';
import { StatusFilter } from './status-filter';

// Only small screens open it, and it brings the dialog code with it.
const FilterSheet = lazy(() => import('./filter-sheet'));

/** From here the answers are a table; below it, cards. */
export const TABLE_QUERY = '(min-width: 48rem)';
/** From here the table has a position column and the category sits next to the search. */
export const WIDE_QUERY = '(min-width: 64rem)';

type FitResultsProps = {
  model: string;
  serial: number | string;
  search: FitSearch;
  onChange: ChangeSearch;
};

export function FitResults({ model, serial, search, onChange }: FitResultsProps) {
  const queryClient = useQueryClient();
  const filters = filtersOf(search);
  const { data, error, isPlaceholderData, refetch } = useQuery(
    fitQuery(model, String(serial), filters),
  );

  // A merged record answers as the machine it was merged into, and "BFB-31000" as 31000. Give the
  // URL that one spelling, and the cache the same answer under it, so nothing loads twice.
  const canonicalise = useEffectEvent((answer: FitResponse) => {
    if (answer.model.id === model && answer.serial === serial) return;
    queryClient.setQueryData(
      queryKeys.fit(answer.model.id, String(answer.serial), filters),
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
        <h2 id="results-title" className="text-base font-semibold">
          <DataText>{view ? `Parts for ${machineOf(view)}` : 'Parts'}</DataText>
        </h2>
        {/* Always mounted: a live region must exist before its text changes. */}
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {data
            ? countText(data, isFiltered(search))
            : error
              ? 'No parts to show.'
              : 'Loading parts.'}
        </p>
      </div>
      {view ? <Controls data={view} search={search} onChange={onChange} /> : null}
      {data ? (
        <Answers data={data} stale={isPlaceholderData} search={search} onChange={onChange} />
      ) : error ? (
        <NoAnswers error={error} onRetry={() => void refetch()} />
      ) : (
        <ResultsSkeleton />
      )}
    </section>
  );
}

const machineOf = ({ model, serialText }: FitResponse) =>
  `${model.make} ${model.name} at ${serialText}`;

/**
 * "274 answers covering 232 parts." or "6 of 274 answers.", and the positions that have no part at
 * all. A part used on both sides of a machine has an answer for each.
 */
function countText({ items, total, openPositions }: FitResponse, filtered: boolean) {
  const open = items.filter((item) => item.partId === null).length;
  const answers = count(total - openPositions, 'answer');
  const parts = new Set(items.flatMap((item) => item.partId ?? [])).size;
  return (
    (filtered
      ? `${items.length - open} of ${answers}.`
      : `${answers} covering ${count(parts, 'part')}.`) +
    (open > 0 ? ` ${count(open, 'position')} with no part.` : '')
  );
}

function NoAnswers({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const code = error instanceof ApiError ? error.code : null;
  const badSerial = ['empty', 'bad-format', 'wrong-prefix', 'out-of-span'].includes(code ?? '');
  return (
    <ErrorState
      title="No answers"
      error={error}
      onRetry={onRetry}
      action={code === 'unknown-model' ? <ExampleLink /> : null}
    >
      {/* The field above has the whole message. */}
      {badSerial ? (
        <p>Correct the serial above.</p>
      ) : code === 'unknown-model' ? (
        <p>This machine is not in the catalogue. Pick one from the list above.</p>
      ) : null}
    </ErrorState>
  );
}

type ControlsProps = { data: FitResponse; search: FitSearch; onChange: ChangeSearch };

/** The status counts, the text search and the filters. They need an answer only for its counts. */
function Controls({ data, search, onChange }: ControlsProps) {
  const wide = useMediaQuery(WIDE_QUERY);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Keeps the sheet mounted after the first open, so its closing animation and focus return run.
  const [sheetWanted, setSheetWanted] = useState(false);
  // A wide window has no sheet. Narrow again, it must not open by itself.
  if (wide && sheetOpen) setSheetOpen(false);
  const filterButton = useRef<HTMLButtonElement>(null);
  const inSheet = [search.category, search.sort, search.order].filter(Boolean).length;

  return (
    <>
      <StatusFilter
        counts={data.counts}
        selected={search.status ?? []}
        onToggle={(status) => {
          // From the current URL, not from this render: two quick presses both count.
          onChange((current) => ({ status: toggleStatus(current.status, status) }));
        }}
      />
      {/* On a phone the list is long, so the search and the filters stay in reach. */}
      <div className="flex gap-2 max-md:sticky max-md:top-0 max-md:z-10 max-md:-mx-4 max-md:border-b max-md:bg-background max-md:px-4 max-md:py-2 lg:gap-6">
        <div className="min-w-0 flex-1 lg:max-w-sm">
          <SearchBox
            value={search.q ?? ''}
            onSearch={(q) => {
              onChange({ q: q === '' ? undefined : q }, { replace: true });
            }}
          />
        </div>
        {wide ? (
          <>
            <CategoryField
              categories={data.categories}
              value={search.category}
              onChange={onChange}
            />
            {/* An empty list has this button too, in its message. */}
            {isFiltered(search) && data.items.length > 0 ? (
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  onChange(NO_FILTERS);
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </>
        ) : (
          <Button
            ref={filterButton}
            variant="outline"
            size="lg"
            className="border-input bg-card"
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            onClick={() => {
              setSheetWanted(true);
              setSheetOpen(true);
            }}
          >
            <SlidersHorizontalIcon aria-hidden="true" />
            Filters{inSheet > 0 ? ` (${inSheet})` : ''}
          </Button>
        )}
      </div>
      {!wide && sheetWanted ? (
        <Suspense fallback={null}>
          <FilterSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            triggerRef={filterButton}
            search={search}
            categories={data.categories}
            shown={data.items.length}
            onChange={onChange}
          />
        </Suspense>
      ) : null}
    </>
  );
}

type AnswersProps = {
  data: FitResponse;
  /** The answers of the previous filters, on screen while the new ones load. */
  stale: boolean;
  search: FitSearch;
  onChange: ChangeSearch;
};

function Answers({ data, stale, search, onChange }: AnswersProps) {
  const table = useMediaQuery(TABLE_QUERY);
  const wide = useMediaQuery(WIDE_QUERY);
  const groups = groupByPosition(data.items);
  const label = `Answers for ${machineOf(data)}`;
  const { duplicate } = data;

  return (
    <div aria-busy={stale} className={cn('space-y-4 transition-opacity', stale && 'opacity-60')}>
      {duplicate ? (
        <Notice>
          <p>{duplicate.message}</p>
          <DeskLink issueId={duplicate.issueId} about="machine entered twice" />
        </Notice>
      ) : null}
      {search.status?.includes('unknown') && data.counts.unknown > 0 ? (
        <p className="text-sm">Unknown means the records are missing or disagree.</p>
      ) : null}
      {data.items.length === 0 ? (
        <NothingFound data={data} search={search} onChange={onChange} />
      ) : table ? (
        <ResultsTable
          groups={groups}
          total={data.items.length}
          search={search}
          onChange={onChange}
          positionColumn={wide}
          label={label}
        />
      ) : (
        <ResultsCards groups={groups} label={label} />
      )}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg border border-status-unknown-border bg-status-unknown-soft px-3 py-2.5 text-sm">
      <TriangleAlertIcon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-status-unknown"
      />
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function NothingFound({ data, search, onChange }: ControlsProps) {
  const { status, category, q } = search;
  const all = count(data.total - data.openPositions, 'answer');
  // Not a failed search but good news: the records answer for every part.
  const allKnown =
    status?.length === 1 && status[0] === 'unknown' && category === undefined && q === undefined;
  return (
    <EmptyState
      Icon={allKnown ? CircleCheckIcon : SearchXIcon}
      title={allKnown ? `Nothing is Unknown at ${data.serialText}` : 'No parts match these filters'}
      action={
        <Button
          variant="outline"
          onClick={() => {
            onChange(NO_FILTERS);
          }}
        >
          {allKnown ? `Show all ${all}` : 'Clear filters'}
        </Button>
      }
    >
      <p>
        {allKnown
          ? 'The records give a clear answer for every part.'
          : `This machine has ${all} at this serial. Clear the filters to see them.`}
      </p>
    </EmptyState>
  );
}
