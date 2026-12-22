import { useIsMutating, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon, CircleCheckIcon, InboxIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ApiError } from '@/api-client/client';
import {
  issueQuery,
  issuesOfKind,
  issuesQuery,
  queryKeys,
  SANDBOX_WRITE,
} from '@/api-client/queries';
import type { IssueView } from '@/api-client/types';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Button } from '@/components/ui/button';
import { MAX_FIXES, type Fix, type IssueKind } from '@/core/client';
import { onSessionCleared } from '@/lib/desk-storage';
import { count } from '@/lib/format';
import { linkClass } from '@/lib/styles';
import { cn } from '@/lib/utils';
import { BulkBar } from './bulk-bar';
import { decisionText } from './choices';
import { LOADING_DESK, QueueSkeleton } from './desk-page';
import { IssueList, type IssueListHandle } from './issue-list';
import { IssuePane } from './issue-pane';
import { KindFilter } from './kind-filter';
import {
  hasRoomFor,
  limitText,
  redo,
  sameFixes,
  select,
  stage,
  undo,
  unselect,
  unstage,
} from './session';
import { StagedTray, type Problem } from './staged-tray';
import { useDeskDispatch, useDeskSelector } from './store';
import { usePreview } from './use-preview';
import { fixedBy, useSaveFixes } from './use-save-fixes';

type DeskProps = {
  /** Both from the URL. null: every kind, and no open issue. */
  kind: IssueKind | null;
  issueId: string | null;
  onKind: (kind: IssueKind | null) => void;
};

const NO_ISSUES: readonly IssueView[] = [];

/** Where typing must stay typing: Ctrl+Z there takes back text. Dialogs keep their keys too. */
const KEEPS_ITS_KEYS =
  'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable], [role="alertdialog"]';

/**
 * What went wrong with the list that was sent, or null when that no longer matters. The staged
 * list may have changed since. A rejected fix is named by its issue, and only while it is staged
 * as it was. Any other failure stays until the next save.
 */
function problemOf(error: Error, sent: readonly Fix[], staged: readonly Fix[]): Problem | null {
  const index = error instanceof ApiError ? error.fixIndex : null;
  const rejected = index === null ? undefined : sent[index];
  const matters = rejected ? staged.some((fix) => sameFixes([fix], [rejected])) : staged.length > 0;
  return matters ? { issueId: rejected?.issueId ?? null, message: error.message } : null;
}

/**
 * The fitment desk. The URL says what is open, the Query cache holds the queue, and the Redux
 * session (see store.ts) holds what is staged. This component joins them.
 */
export function Desk({ kind, issueId, onKind }: DeskProps) {
  const queryClient = useQueryClient();
  const dispatch = useDeskDispatch();
  const staged = useDeskSelector((session) => session.staged);
  const past = useDeskSelector((session) => session.past);
  const future = useDeskSelector((session) => session.future);
  const selected = useDeskSelector((session) => session.selected);
  const save = useSaveFixes();
  const writing = useIsMutating({ mutationKey: SANDBOX_WRITE.mutationKey }) > 0;
  const {
    data: queue,
    error: queueError,
    dataUpdatedAt: queueAt,
    isFetching: queueLoading,
    refetch,
  } = useQuery({
    ...issuesQuery(),
    // The drafts follow a save in another tab at once, so the queue must not wait to be stale. Not
    // while a write runs here: the old queue would come back, and the write asks again anyway.
    refetchOnWindowFocus: writing ? false : 'always',
  });
  const preview = usePreview(staged, writing);
  /** null until something happens here: the live region then follows the queue. */
  const [message, setMessage] = useState<string | null>(null);
  /** The problems this visit has seen fixed, so an open one still says so during the next save. */
  const [fixed, setFixed] = useState<readonly string[]>([]);
  // To say what each fix decides. Staging one has loaded its details already, and the wording does
  // not get old, so this asks for something only after a reload or a write.
  const details = useQueries({
    queries: staged.map((fix) => ({ ...issueQuery(fix.issueId), staleTime: Infinity })),
  });

  const listRef = useRef<IssueListHandle>(null);
  const queueTitleRef = useRef<HTMLHeadingElement>(null);
  const trayTitleRef = useRef<HTMLHeadingElement>(null);

  const all = queue?.issues ?? NO_ISSUES;
  const savedTotal = queue?.fixTotal ?? 0;
  const shown = issuesOfKind(all, kind);
  // While a save runs, its issues are already out of the queue; the tray still names them.
  const known = save.isPending ? (save.context?.before?.issues ?? all) : all;
  const issueOf = (id: string) => known.find((issue) => issue.id === id) ?? null;
  // Only what is on the list counts as selected, so a bulk fix never touches a row out of sight.
  const ticked = shown.filter((issue) => selected.includes(issue.id));

  const tickedIds = new Set(ticked.map((issue) => issue.id));
  const stagedIds = new Set(staged.map((fix) => fix.issueId));

  const problem =
    (save.error ? problemOf(save.error, save.variables, staged) : null) ??
    (preview.error ? problemOf(preview.error, staged, staged) : null);
  // Not every fix is a save of this visit: one can end after the steward left and came back, or run
  // in another tab. So a queue that is newer than the open problem's details decides. Not while a
  // write runs: until it ends, its problems are out of the queue only for now.
  const inQueue = all.some((issue) => issue.id === issueId);
  const detailAt =
    issueId === null
      ? 0
      : (queryClient.getQueryState(queryKeys.issue(issueId))?.dataUpdatedAt ?? 0);
  const gone = !inQueue && !writing && !queueLoading && detailAt > 0 && queueAt >= detailAt;
  const knownFixed = issueId !== null && fixed.includes(issueId);
  if (issueId !== null && gone && !knownFixed) setFixed([...fixed, issueId]);
  // After a reset in another tab it is back.
  if (inQueue && knownFixed) setFixed(fixed.filter((id) => id !== issueId));

  /** Every way to change the staged list says what happened, for those who cannot see it. */
  function stageFixes(fixes: readonly Fix[]): string | null {
    if (!hasRoomFor(staged, fixes, savedTotal)) return limitText(savedTotal);
    dispatch(stage(fixes));
    setMessage(`Staged ${count(fixes.length, 'fix', 'fixes')}.`);
    return null;
  }
  function remove(id: string) {
    dispatch(unstage(id));
    setMessage(`Removed. ${count(staged.length - 1, 'fix', 'fixes')} staged.`);
  }
  function step(direction: 'undo' | 'redo') {
    const target = (direction === 'undo' ? past : future).at(-1);
    if (!target) return;
    dispatch(direction === 'undo' ? undo() : redo());
    setMessage(
      `${direction === 'undo' ? 'Undone' : 'Redone'}. ${count(target.length, 'fix', 'fixes')} staged.`,
    );
  }
  function saveAll() {
    // A second click can come before the button knows that the first one is running.
    if (queryClient.isMutating({ mutationKey: SANDBOX_WRITE.mutationKey }) > 0) return;
    setMessage('');
    save.mutate(staged, {
      onSuccess: (result, sent) => {
        setFixed((before) => [...before, ...fixedBy(sent, result)]);
        // Save has nothing left to do: move to the result, unless the steward has moved on.
        const focused = document.activeElement;
        if (focused === document.body || focused?.closest('[aria-labelledby="staged-title"]'))
          trayTitleRef.current?.focus();
      },
    });
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.altKey)
      return;
    if (event.target instanceof Element && event.target.closest(KEEPS_ITS_KEYS)) return;
    event.preventDefault();
    step(event.shiftKey ? 'redo' : 'undo');
  });
  const onCleared = useEffectEvent(() => {
    save.reset();
    setFixed([]);
    setMessage('');
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onShortcut(event);
    };
    document.addEventListener('keydown', listener);
    const stop = onSessionCleared(() => {
      onCleared();
    });
    return () => {
      document.removeEventListener('keydown', listener);
      stop();
    };
  }, []);

  // Undo and Remove can take the focused button away. The panel's heading takes over.
  const [firstStaged] = useState(staged);
  useEffect(() => {
    // Not in a tab that only follows another one.
    if (staged !== firstStaged && document.hasFocus() && document.activeElement === document.body)
      trayTitleRef.current?.focus({ preventScroll: true });
  }, [staged, firstStaged]);

  // Opening an issue here moves the focus to it, and closing it (phones, Back) to its row. The
  // issue of the first render came with the page, whose own heading has the focus.
  const [firstIssue] = useState(issueId);
  const [moved, setMoved] = useState(false);
  if (!moved && issueId !== firstIssue) setMoved(true);
  const lastIssue = useRef(issueId);
  useEffect(() => {
    const closed = lastIssue.current;
    lastIssue.current = issueId;
    if (issueId === null && closed !== null && !listRef.current?.focusIssue(closed))
      queueTitleRef.current?.focus();
  }, [issueId]);

  // The next row down that still needs a decision, then on from the top.
  const openIndex = shown.findIndex((issue) => issue.id === issueId);
  const next = [...shown.slice(openIndex + 1), ...shown.slice(0, Math.max(openIndex, 0))].find(
    (issue) => !stagedIds.has(issue.id),
  );
  const nextLink = next ? (
    <Button asChild size="lg" variant="outline">
      <Link
        to="/desk"
        search={(current: object) => ({ ...current, issue: next.id })}
        resetScroll={false}
        preload={false}
      >
        Open the next problem
      </Link>
    </Button>
  ) : null;

  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)_20rem]">
      <p role="status" className="sr-only">
        {message ??
          (queue
            ? `${count(queue.total, 'problem')} in the queue.`
            : queueError
              ? 'The queue did not load.'
              : LOADING_DESK)}
      </p>
      <section
        aria-labelledby="queue-title"
        className={cn(
          'flex h-[70dvh] min-h-80 flex-col rounded-lg border bg-card lg:sticky lg:top-4 lg:row-span-2 lg:h-[calc(100dvh-8.5rem)] xl:row-span-1',
          // A phone shows the queue or a problem, not both.
          issueId !== null && 'max-lg:hidden',
        )}
      >
        <div className="space-y-2.5 border-b p-2.5">
          <h2
            ref={queueTitleRef}
            id="queue-title"
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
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
                      if (box)
                        box.indeterminate = ticked.length > 0 && ticked.length < shown.length;
                    }}
                    onChange={() => {
                      dispatch(
                        select(
                          ticked.length === shown.length ? [] : shown.map((issue) => issue.id),
                        ),
                      );
                    }}
                    className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
            room={
              MAX_FIXES - savedTotal - staged.filter((fix) => !tickedIds.has(fix.issueId)).length
            }
            onStage={stageFixes}
            onStaged={(ids, all) => {
              dispatch(unselect(ids));
              if (all) queueTitleRef.current?.focus();
            }}
            onClear={() => {
              dispatch(select([]));
              // The bar goes away with the button that was pressed.
              queueTitleRef.current?.focus();
            }}
          />
        ) : null}
        {shown.length > 0 ? (
          <IssueList
            ref={listRef}
            issues={shown}
            kind={kind}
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
                {queue.total === 0
                  ? 'Every problem is fixed.'
                  : 'No problems of this kind are left.'}
              </p>
            ) : queueError ? (
              <ErrorState
                title="The queue did not load"
                error={queueError}
                onRetry={() => void refetch()}
              />
            ) : (
              <>
                <p className="mb-2 text-sm text-muted-foreground">Loading the problems.</p>
                <QueueSkeleton />
              </>
            )}
          </div>
        )}
      </section>

      <div className={cn('min-w-0 space-y-3', issueId === null && 'max-lg:hidden')}>
        {issueId === null && queue?.total === 0 ? (
          <EmptyState
            Icon={CircleCheckIcon}
            title="Every problem is fixed"
            action={
              <Link to="/" className={cn(linkClass, 'text-sm')}>
                Go to the Fit check
              </Link>
            }
          >
            <p>Reset the demo data to bring the problems back.</p>
          </EmptyState>
        ) : issueId === null ? (
          <EmptyState Icon={InboxIcon} title="No problem is open">
            <p>Pick one from the list to see the records behind it and the ways to fix it.</p>
          </EmptyState>
        ) : (
          <>
            <Button asChild variant="outline" className="lg:hidden">
              <Link
                to="/desk"
                search={(current: object) => ({ ...current, issue: undefined })}
                // Else the router calls it the current page: the desk is open, with more in its URL.
                activeOptions={{ exact: true }}
                resetScroll={false}
              >
                <ArrowLeftIcon aria-hidden="true" />
                All problems
              </Link>
            </Button>
            {knownFixed && !inQueue ? (
              <EmptyState Icon={CircleCheckIcon} title="This problem is fixed" action={nextLink}>
                <p>Its answers follow the new records now. Reset the demo data to bring it back.</p>
              </EmptyState>
            ) : (
              <IssuePane
                key={issueId}
                issueId={issueId}
                row={issueOf(issueId)}
                takeFocus={moved}
                staged={staged.find((fix) => fix.issueId === issueId) ?? null}
                onStage={(fix) => stageFixes([fix])}
                onUnstage={() => {
                  remove(issueId);
                }}
                preview={preview}
                action={nextLink}
                toStaged={
                  <p className="mt-3 text-sm xl:hidden">
                    {count(staged.length, 'fix', 'fixes')} ready to save.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        trayTitleRef.current?.focus();
                      }}
                      className={cn(linkClass, 'cursor-pointer max-lg:min-h-11')}
                    >
                      Go to the staged fixes
                    </button>
                  </p>
                }
              />
            )}
          </>
        )}
      </div>

      <div className="xl:sticky xl:top-4">
        <StagedTray
          titleRef={trayTitleRef}
          staged={staged}
          savedTotal={savedTotal}
          issueOf={issueOf}
          decisionOf={(fix) =>
            decisionText(
              details.find(({ data }) => data?.issue.id === fix.issueId)?.data ?? null,
              fix,
            )
          }
          // Not while a write runs: its problems are out of the queue, but not fixed yet.
          settled={queue !== undefined && !writing}
          preview={preview}
          problem={problem}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          saving={save.isPending}
          busy={writing}
          lastSave={save.data ?? null}
          onUndo={() => {
            step('undo');
          }}
          onRedo={() => {
            step('redo');
          }}
          onRemove={remove}
          onSave={saveAll}
        />
      </div>
    </div>
  );
}

function Key({ children }: { children: string }) {
  return (
    <kbd className="rounded-sm border bg-muted px-1 font-sans font-medium text-foreground">
      {children}
    </kbd>
  );
}
