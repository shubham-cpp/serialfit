import { Link } from '@tanstack/react-router';
import { CheckIcon } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import type { IssueView } from '@/api-client/types';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KIND } from './kinds';

type IssueCardProps = {
  issue: IssueView;
  /** It is the one in the detail pane. */
  open: boolean;
  staged: boolean;
  selected: boolean;
  onToggle: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
};

/** One problem in the queue: a checkbox for bulk fixes, and a link that opens it. */
export function IssueCard({ issue, open, staged, selected, onToggle, onKeyDown }: IssueCardProps) {
  const { label, Icon } = KIND[issue.kind];
  const machine = issue.machine ?? 'On no machine';
  const place = issue.positionName ?? 'The whole machine';
  return (
    <div
      className={cn(
        // Forced colours would draw a transparent edge, so every row would look open.
        'relative flex items-start border-b border-l-3 border-l-transparent transition-[background-color] hover:bg-accent forced-colors:border-l-[Canvas]',
        open &&
          'border-l-brand bg-brand-soft hover:bg-brand-soft forced-colors:border-l-[Highlight]',
      )}
    >
      {/* The label is the touch target, and lies above the link that covers the card. */}
      <label className="relative z-1 flex shrink-0 cursor-pointer items-start py-3 pr-2 pl-2.5 max-lg:min-h-11 max-lg:min-w-11">
        <span className="sr-only">
          Select {label}, {machine}, {place}
        </span>
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          onKeyDown={onKeyDown}
          className="mt-0.5 size-4 accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </label>
      <Link
        to="/desk"
        search={(current: object) => ({ ...current, issue: issue.id })}
        resetScroll={false}
        // The queue already has what the pane needs first, and each preload is a request.
        preload={false}
        onKeyDown={onKeyDown}
        data-issue={issue.id}
        className="min-w-0 flex-1 py-2.5 pr-3 text-sm outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
      >
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Icon aria-hidden="true" className="size-3.5 shrink-0" />
          {label}
          {staged ? (
            <span className="ml-auto inline-flex items-center gap-1 font-semibold text-brand">
              <CheckIcon aria-hidden="true" className="size-3.5" />
              Staged
            </span>
          ) : null}
        </span>{' '}
        <span className="block font-medium">{machine}</span>{' '}
        <span className="flex justify-between gap-3">
          <span className="min-w-0">{place}</span>{' '}
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {issue.impact} Unknown
          </span>
        </span>
      </Link>
    </div>
  );
}

/** What a queue reader hears after a jump: also used as the name of the detail pane. */
export const issueTitle = (issue: IssueView) =>
  `${KIND[issue.kind].label}: ${issue.positionName ?? issue.machine ?? 'on no machine'}`;

export const impactText = (issue: IssueView) =>
  `${count(issue.impact, 'answer')} ${issue.impact === 1 ? 'is' : 'are'} Unknown because of it, across all ${
    // A replacement holds on every machine; the other problems are about one.
    issue.kind === 'broken-chain' ? 'machines and serials' : 'serials'
  }.`;
