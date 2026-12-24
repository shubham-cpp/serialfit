import type { RefObject } from 'react';
import { issuesOfKind } from '@/api-client/queries';
import type { IssuesResponse } from '@/api-client/types';
import { ErrorState } from '@/components/error-state';
import { MAX_FIXES, type Fix, type IssueKind } from '@/core/client';
import { cn } from '@/lib/utils';
import { BulkBar } from './bulk-bar';
import { QueueSkeleton } from './desk-page';
import { IssueList, type IssueListHandle } from './issue-list';
import { KindFilter } from './kind-filter';
import { select, unselect } from './session';
import { useDeskDispatch, useDeskSelector } from './store';

type QueuePanelProps = {
  /** null: not loaded, or failed with `error`. */
  queue: IssuesResponse | null;
  error: Error | null;
  onRetry: () => void;
  kind: IssueKind | null;
  onKind: (kind: IssueKind | null) => void;
  /** The open issue. */
  issueId: string | null;
  /** Returns a message when the fixes do not fit, else null. */
  onStage: (fixes: readonly Fix[]) => string | null;
  listRef: RefObject<IssueListHandle | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
};

/** The problems that are left: filter them, tick some for one bulk fix, or open one. */
export function QueuePanel({
  queue,
  error,
  onRetry,
  kind,
  onKind,
  issueId,
  onStage,
  listRef,
  titleRef,
}: QueuePanelProps) {
  const dispatch = useDeskDispatch();
  const staged = useDeskSelector((session) => session.staged);
  const selected = useDeskSelector((session) => session.selected);
  const all = queue?.issues ?? [];
  const shown = issuesOfKind(all, kind);
  // Only what is on the list counts as selected, so a bulk fix never touches a row out of sight.
  const ticked = shown.filter((issue) => selected.includes(issue.id));
  const tickedIds = new Set(ticked.map((issue) => issue.id));
  const stagedIds = new Set(staged.map((fix) => fix.issueId));
  const savedTotal = queue?.fixTotal ?? 0;

  return (
    <section
      aria-labelledby="queue-title"
      className={cn(
        'flex h-[70dvh] min-h-80 flex-col overflow-clip surface lg:sticky lg:top-4 lg:row-span-2 lg:h-[calc(100dvh-9.875rem)] xl:row-span-1',
        // A phone shows the queue or a problem, not both.
        issueId !== null && 'max-lg:hidden',
      )}
    >
      <div className="space-y-2.5 border-b p-3">
        <h2 ref={titleRef} id="queue-title" tabIndex={-1} className="text-heading">
          Problems
        </h2>
        {queue ? (
          <KindFilter
            queue={queue}
            kind={kind}
            onChange={onKind}
            hiddenOnPhone={issueId !== null}
          />
        ) : null}
        {shown.length > 0 ? (
          <div className="flex items-center justify-between gap-3 text-xs empty:hidden">
            {/* Only problems of one kind can be fixed together. */}
            {kind === null ? null : (
              <label className="flex cursor-pointer items-center gap-2 max-lg:min-h-11">
                <input
                  type="checkbox"
                  checked={ticked.length === shown.length}
                  ref={(box) => {
                    if (box) {
                      box.indeterminate = ticked.length > 0 && ticked.length < shown.length;
                    }
                  }}
                  onChange={() => {
                    dispatch(
                      select(ticked.length === shown.length ? [] : shown.map((issue) => issue.id)),
                    );
                  }}
                  className="size-4 accent-brand"
                />
                Select all
              </label>
            )}
            <p className="text-muted-foreground max-lg:hidden">
              On a row: <Key>J</Key> <Key>K</Key> move, <Key>X</Key> selects
            </p>
          </div>
        ) : null}
      </div>
      {ticked.length > 0 ? (
        <BulkBar
          // Another kind of problem is another question.
          key={kind}
          selected={ticked}
          // Changing a fix that is staged takes no room.
          room={MAX_FIXES - savedTotal - staged.filter((fix) => !tickedIds.has(fix.issueId)).length}
          onStage={onStage}
          onStaged={(ids, none) => {
            dispatch(unselect(ids));
            if (none) titleRef.current?.focus();
          }}
          onClear={() => {
            dispatch(select([]));
            // The bar goes away with the button that was pressed.
            titleRef.current?.focus();
          }}
        />
      ) : null}
      {shown.length > 0 ? (
        <IssueList
          // Another filter starts at the top. (The bar above it has the kind as its key.)
          key={`list-${kind ?? 'all'}`}
          ref={listRef}
          issues={shown}
          openId={issueId}
          stagedIds={stagedIds}
          selectedIds={tickedIds}
          onToggle={(id) => {
            // Made from the queue, so ids that are no longer in it drop out.
            const ids = all.map((issue) => issue.id);
            dispatch(select(ids.filter((each) => selected.includes(each) !== (each === id))));
          }}
        />
      ) : (
        <div className="p-2.5">
          {queue ? (
            <p className="text-sm">
              {queue.total === 0 ? 'Every problem is fixed.' : 'No problems of this kind are left.'}
            </p>
          ) : error ? (
            <ErrorState title="The queue did not load" error={error} onRetry={onRetry} />
          ) : (
            <>
              <p className="mb-2 text-sm text-muted-foreground">Loading the problems.</p>
              <QueueSkeleton />
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Key({ children }: { children: string }) {
  return (
    <kbd className="rounded-sm border bg-muted px-1 font-sans font-medium text-foreground">
      {children}
    </kbd>
  );
}
