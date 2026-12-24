import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  type KeyboardEvent,
  type Ref,
} from 'react';
import type { IssueView } from '@/api-client/types';
import { IssueCard } from './issue-card';

export type IssueListHandle = {
  /** Puts the focus on an issue's link. False when the issue is not in the list. */
  focusIssue: (id: string) => boolean;
};

type IssueListProps = {
  issues: readonly IssueView[];
  openId: string | null;
  stagedIds: ReadonlySet<string>;
  selectedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  ref?: Ref<IssueListHandle>;
};

/**
 * The queue. Tab reaches everything; J, K and X are quicker, and work only on a row, so they never
 * take a key from a screen reader or a text field.
 */
export function IssueList({
  issues,
  openId,
  stagedIds,
  selectedIds,
  onToggle,
  ref,
}: IssueListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  // Issue ids hold no quotes (ID_PATTERN), so this needs no escaping.
  const linkTo = (id: string | undefined) =>
    listRef.current?.querySelector<HTMLElement>(`[data-issue="${id ?? ''}"]`) ?? null;

  useImperativeHandle(ref, () => ({
    focusIssue: (id) => {
      const link = linkTo(id);
      link?.focus();
      return link !== null;
    },
  }));

  // A link to an issue brings its row into view, once the queue is there. A click finds it there.
  const showOpen = useEffectEvent(() => {
    if (openId !== null) linkTo(openId)?.scrollIntoView({ block: 'nearest' });
  });
  useEffect(() => {
    showOpen();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- opening another problem is the trigger
  }, [openId]);

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'x') onToggle(issues[index]?.id ?? '');
    else if (key === 'j') linkTo(issues[index + 1]?.id)?.focus();
    else if (key === 'k') linkTo(issues[index - 1]?.id)?.focus();
    else return;
    event.preventDefault();
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <ul ref={listRef} role="list" aria-label="Problems, most Unknown answers first">
        {issues.map((issue, index) => (
          // Marking a duplicate as two machines can open hundreds of gaps: the browser lays out
          // only the rows near the scroll area.
          <li
            key={issue.id}
            className="[contain-intrinsic-size:auto_5rem] [content-visibility:auto]"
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
        ))}
      </ul>
    </div>
  );
}
