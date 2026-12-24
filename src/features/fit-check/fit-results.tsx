import {
  CircleCheckIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { lazy, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/api-client/client';
import type { FitResponse } from '@/api-client/types';
import { DeskLink } from '@/components/desk-link';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LazyDialog } from '@/components/lazy-dialog';
import { Button } from '@/components/ui/button';
import { count } from '@/lib/format';
import { useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';
import { CategoryField, type ChangeSearch } from './filter-fields';
import { ResultsCards } from './results-cards';
import { machineOf } from './results';
import { ResultsSkeleton } from './results-skeleton';
import { ResultsTable } from './results-table';
import { isFiltered, NO_FILTERS, toggleStatus, type FitSearch } from './search';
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
  /** The answers, the last ones while others load or after a failed filter change, or null. */
  view: FitResponse | null;
  /** `view` answers other filters than the URL's: more is on the way. */
  stale: boolean;
  error: Error | null;
  onRetry: () => void;
  search: FitSearch;
  onChange: ChangeSearch;
};

/** The controls and the answers: a chunk of its own, next to the first request (results.tsx). */
export default function FitResults({
  view,
  stale,
  error,
  onRetry,
  search,
  onChange,
}: FitResultsProps) {
  return (
    <>
      {view ? <Controls data={view} search={search} onChange={onChange} /> : null}
      {error ? (
        <NoAnswers error={error} onRetry={onRetry} />
      ) : view ? (
        <Answers data={view} stale={stale} search={search} onChange={onChange} />
      ) : (
        <ResultsSkeleton />
      )}
    </>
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
  const filterButton = useRef<HTMLButtonElement>(null);
  // A wide window has no sheet. Narrow again, it must not open by itself.
  if (wide && sheetOpen) setSheetOpen(false);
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
            variant="outline"
            size="lg"
            ref={filterButton}
            className="border-input!"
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
        <LazyDialog>
          <FilterSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            triggerRef={filterButton}
            search={search}
            categories={data.categories}
            shown={data.items.filter((item) => item.partId !== null).length}
            onChange={onChange}
          />
        </LazyDialog>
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
          answers={data.items}
          search={search}
          onChange={onChange}
          positionColumn={wide}
          label={label}
        />
      ) : (
        <ResultsCards answers={data.items} label={label} />
      )}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-xl border border-status-unknown-border bg-status-unknown-soft px-3 py-2.5 text-sm">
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
