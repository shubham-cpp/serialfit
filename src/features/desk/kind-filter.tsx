import { useEffect, useRef } from 'react';
import type { IssuesResponse } from '@/api-client/types';
import type { IssueKind } from '@/core/client';
import { cn } from '@/lib/utils';
import { KIND, KIND_ORDER } from './kinds';

type KindFilterProps = {
  queue: IssuesResponse;
  /** null: every kind. */
  kind: IssueKind | null;
  onChange: (kind: IssueKind | null) => void;
  /** A phone hides the queue behind an open problem, which also scrolls this row back. */
  hiddenOnPhone: boolean;
};

/** Scrolls the row until the whole button shows. Not scrollIntoView: that could scroll the page. */
function showWhole(row: HTMLElement, button: Element) {
  const { left, right } = row.getBoundingClientRect();
  const box = button.getBoundingClientRect();
  if (box.right > right) row.scrollLeft += box.right - right + 4;
  else if (box.left < left) row.scrollLeft -= left - box.left + 4;
}

export function KindFilter({ queue, kind, onChange, hiddenOnPhone }: KindFilterProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    const pressed = row?.querySelector('[aria-pressed="true"]');
    if (row && pressed) showWhole(row, pressed);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- both change what is pressed or in view
  }, [kind, hiddenOnPhone]);

  const options = [
    { value: null, label: 'All', total: queue.total },
    ...KIND_ORDER.map((value) => ({
      value,
      label: KIND[value].plural,
      total: queue.counts[value],
    })),
  ];
  // On a phone, one row that scrolls sideways (padded for the focus outline), to leave room for the
  // queue.
  return (
    <div
      ref={rowRef}
      role="group"
      aria-label="Filter by kind"
      className="flex gap-1.5 max-lg:-m-1 max-lg:overflow-x-auto max-lg:p-1 lg:flex-wrap"
    >
      {options.map(({ value, label, total }) => (
        <button
          key={label}
          type="button"
          aria-pressed={value === kind}
          onClick={() => {
            onChange(value);
          }}
          // The browser leaves a button that is half in view where it is.
          onFocus={(event) => {
            if (rowRef.current) showWhole(rowRef.current, event.currentTarget);
          }}
          className={cn(
            'shrink-0 rounded-full border bg-card px-2.5 py-1 transition-colors text-xs font-medium hover:bg-accent max-lg:min-h-11 max-lg:px-3',
            // Pressed is a darker edge and an underline, not only another colour.
            'aria-pressed:border-foreground aria-pressed:underline aria-pressed:decoration-2 aria-pressed:underline-offset-4',
          )}
        >
          {label} <span className="font-semibold tabular-nums">{total}</span>
        </button>
      ))}
    </div>
  );
}
