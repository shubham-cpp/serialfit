import { STATUS_ORDER } from '@/core/client';
import type { FitStatus, StatusCounts } from '@/core/client';
import { STATUS_STYLE } from '@/lib/fit-status';
import { cn } from '@/lib/utils';

type StatusFilterProps = {
  counts: StatusCounts;
  /** The pressed statuses. None pressed shows every answer. */
  selected: readonly FitStatus[];
  onToggle: (status: FitStatus) => void;
};

export function StatusFilter({ counts, selected, onToggle }: StatusFilterProps) {
  return (
    <div
      role="group"
      aria-label="Filter by status"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {STATUS_ORDER.map((status) => {
        const { label, Icon, text } = STATUS_STYLE[status];
        const pressed = selected.includes(status);
        return (
          <button
            key={status}
            type="button"
            aria-pressed={pressed}
            onClick={() => {
              onToggle(status);
            }}
            className={cn(
              'flex items-center gap-2 max-lg:min-h-11 surface px-3.5 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              // Pressed is a thicker, darker edge and an underline, not only another colour.
              'aria-pressed:border-foreground aria-pressed:ring-1 aria-pressed:ring-foreground',
            )}
          >
            <Icon aria-hidden="true" className={cn('size-5 shrink-0', text)} />
            <span
              className={cn(
                'flex-1 text-sm font-medium',
                pressed && 'underline decoration-2 underline-offset-4',
              )}
            >
              {label}
            </span>{' '}
            <span className="text-lg leading-none font-medium tracking-tight tabular-nums">
              {counts[status]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
