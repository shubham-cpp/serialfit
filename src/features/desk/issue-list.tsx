import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type KeyboardEvent } from 'react';
import type { Ref } from 'react';
import type { IssueView } from '@/api-client/types';
import type { IssueKind } from '@/core/client';
import { IssueCard } from './issue-card';

export type IssueListHandle = {
  /** Puts the focus on an issue's link. False when the issue is not in the list. */
  focusIssue: (id: string) => boolean;
};

type IssueListProps = {
  issues: readonly IssueView[];
  /** The filter they went through: another one starts at the top. null: every kind. */
  kind: IssueKind | null;
  openId: string | null;
  stagedIds: ReadonlySet<string>;
  selectedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  ref?: Ref<IssueListHandle>;
};

/**
 * The queue. Only the rows near its scroll area are in the page: marking a duplicate as two
 * machines can open hundreds of gaps. Tab reaches everything; J, K and X are quicker, and work
 * only on a row, so they never take a key from a screen reader or a text field.
 */
export function IssueList({
  issues,
  kind,
  openId,
  stagedIds,
  selectedIds,
  onToggle,
  ref,
}: IssueListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // The app does not use React Compiler, so nothing memoizes what this returns.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: issues.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 78,
    getItemKey: (index) => issues[index]?.id ?? index,
    overscan: 8,
  });

  // Issue ids hold no quotes (ID_PATTERN), so this needs no escaping.
  const linkTo = (id: string) =>
    scrollRef.current?.querySelector<HTMLElement>(`[data-issue="${id}"]`) ?? null;

  useImperativeHandle(ref, () => ({
    focusIssue: (id) => {
      const index = issues.findIndex((issue) => issue.id === id);
      if (index === -1) return false;
      virtualizer.scrollToIndex(index);
      toFocus.current = id;
      focusWaiting();
      return true;
    },
  }));

  // A row out of sight is drawn after the scroll. On a phone the whole list was hidden until now,
  // so it first has to measure itself. Each drawing is a render, so look again after every one.
  const toFocus = useRef<string | null>(null);
  function focusWaiting() {
    const link = toFocus.current === null ? null : linkTo(toFocus.current);
    if (!link) return;
    toFocus.current = null;
    link.focus();
  }
  useEffect(focusWaiting);

  // A link to an issue brings its row into view, once the queue is there. A click finds it there.
  const showOpen = useEffectEvent(() => {
    const index = issues.findIndex((issue) => issue.id === openId);
    if (index !== -1) virtualizer.scrollToIndex(index);
  });
  useEffect(() => {
    showOpen();
  }, [openId]);

  const lastKind = useRef(kind);
  useEffect(() => {
    if (lastKind.current === kind) return;
    lastKind.current = kind;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [kind]);

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'x') {
      const issue = issues[index];
      if (issue) onToggle(issue.id);
    } else if (key === 'j' || key === 'k') {
      const next = issues[index + (key === 'j' ? 1 : -1)];
      // Always drawn: the list keeps 8 rows past each edge.
      if (next) linkTo(next.id)?.focus();
    } else return;
    event.preventDefault();
  }

  const items = virtualizer.getVirtualItems();
  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {/* Safari drops the list role when list-style is none. */}
      {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
      <ul
        role="list"
        aria-label="Problems, most Unknown answers first"
        style={{
          paddingTop: items[0]?.start ?? 0,
          paddingBottom: virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0),
        }}
      >
        {items.map(({ index, key }) => {
          const issue = issues[index];
          if (!issue) return null;
          return (
            <li
              key={key}
              data-index={index}
              ref={virtualizer.measureElement}
              aria-setsize={issues.length}
              aria-posinset={index + 1}
            >
              <IssueCard
                issue={issue}
                open={issue.id === openId}
                staged={stagedIds.has(issue.id)}
                selected={selectedIds.has(issue.id)}
                onToggle={() => {
                  onToggle(issue.id);
                }}
                onKeyDown={(event) => {
                  onKeyDown(event, index);
                }}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
