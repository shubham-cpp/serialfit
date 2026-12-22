import { Link } from '@tanstack/react-router';
import { CircleCheckIcon, Redo2Icon, TriangleAlertIcon, Undo2Icon, XIcon } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import type { FixesResponse, IssueView, OutcomeView, SampleView } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { Button } from '@/components/ui/button';
import { MAX_FIXES, type Fix } from '@/core/client';
import { count } from '@/lib/format';
import { linkClass } from '@/lib/styles';
import { cn } from '@/lib/utils';
import { FitCheckLink } from './fit-check-link';
import { issueTitle } from './issue-card';
import { limitText } from './session';
import type { Preview } from './use-preview';

/** The server turned the staged list down. `issueId` names the fix that is wrong, when one is. */
export type Problem = Readonly<{ issueId: string | null; message: string }>;

type StagedTrayProps = {
  staged: readonly Fix[];
  /** How many fixes are saved: they take room too. */
  savedTotal: number;
  /** The queue's entry for an issue, or null when it has none (any more). */
  issueOf: (id: string) => IssueView | null;
  /** What a fix decides, in words. */
  decisionOf: (fix: Fix) => string;
  /** The queue is in, so an issue it does not have is fixed. */
  settled: boolean;
  preview: Preview;
  problem: Problem | null;
  canUndo: boolean;
  canRedo: boolean;
  saving: boolean;
  /** Another write (a reset) is running. */
  busy: boolean;
  /** The last save, shown until something new is staged. */
  lastSave: FixesResponse | null;
  onUndo: () => void;
  onRedo: () => void;
  onRemove: (issueId: string) => void;
  onSave: () => void;
  titleRef?: Ref<HTMLHeadingElement>;
};

/** Everything decided and not saved yet, with undo, redo and Save. */
export function StagedTray({
  staged,
  savedTotal,
  issueOf,
  decisionOf,
  settled,
  preview,
  problem,
  canUndo,
  canRedo,
  saving,
  busy,
  lastSave,
  onUndo,
  onRedo,
  onRemove,
  onSave,
  titleRef,
}: StagedTrayProps) {
  const cannotSave = staged.length === 0 || saving || busy;
  const wrong = staged.findIndex((fix) => fix.issueId === problem?.issueId);
  return (
    <section
      aria-labelledby="staged-title"
      // On a wide screen it ends where the queue does: a long list scrolls inside, so Save stays in
      // view.
      className="flex flex-col gap-3 rounded-lg border bg-card p-4 xl:max-h-[calc(100dvh-8.5rem)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          ref={titleRef}
          id="staged-title"
          tabIndex={-1}
          className="text-base font-semibold whitespace-nowrap tabular-nums outline-none"
        >
          Staged fixes{staged.length > 0 ? ` (${staged.length})` : ''}
        </h2>
        <div className="flex gap-1.5">
          <HistoryButton label="Undo" keys="Control+Z Meta+Z" enabled={canUndo} onPress={onUndo}>
            <Undo2Icon aria-hidden="true" />
          </HistoryButton>
          <HistoryButton
            label="Redo"
            keys="Control+Shift+Z Meta+Shift+Z"
            enabled={canRedo}
            onPress={onRedo}
          >
            <Redo2Icon aria-hidden="true" />
          </HistoryButton>
        </div>
      </div>

      {staged.length === 0 ? (
        lastSave ? (
          <Saved save={lastSave} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Nothing yet. Open a problem and stage a fix. Nothing changes until you save.
          </p>
        )
      ) : (
        <>
          <ol className="divide-y rounded-md border text-sm xl:min-h-24 xl:overflow-y-auto">
            {staged.map((fix, index) => (
              <StagedFix
                key={fix.issueId}
                fix={fix}
                issue={issueOf(fix.issueId)}
                decision={decisionOf(fix)}
                settled={settled}
                error={index === wrong ? (problem?.message ?? null) : null}
                onRemove={() => {
                  onRemove(fix.issueId);
                }}
              />
            ))}
          </ol>
          <Effect preview={preview} />
        </>
      )}

      <div role="alert" className="text-sm font-medium text-destructive empty:hidden">
        {problem
          ? wrong === -1
            ? problem.message
            : `Fix ${wrong + 1} of ${staged.length} does not work. Change or remove it.`
          : null}
      </div>
      {/* Not disabled: a disabled button would lose the keyboard focus. */}
      <Button
        size="lg"
        className="w-full aria-disabled:opacity-50"
        aria-disabled={cannotSave}
        onClick={() => {
          if (!cannotSave) onSave();
        }}
      >
        {saving
          ? 'Saving'
          : staged.length > 0
            ? `Save ${count(staged.length, 'fix', 'fixes')}`
            : 'Save'}
      </Button>
      {savedTotal + staged.length >= MAX_FIXES ? (
        <p className="text-xs text-muted-foreground">{limitText(savedTotal)}</p>
      ) : null}
    </section>
  );
}

type HistoryButtonProps = {
  label: string;
  keys: string;
  enabled: boolean;
  onPress: () => void;
  children: ReactNode;
};

function HistoryButton({ label, keys, enabled, onPress, children }: HistoryButtonProps) {
  return (
    <Button
      variant="outline"
      // Narrow, so that a count in the heading does not push them to a new line.
      className="gap-1 px-1.5 aria-disabled:opacity-50"
      aria-disabled={!enabled}
      aria-keyshortcuts={keys}
      onClick={() => {
        if (enabled) onPress();
      }}
    >
      {children}
      {label}
    </Button>
  );
}

type StagedFixProps = {
  fix: Fix;
  issue: IssueView | null;
  decision: string;
  settled: boolean;
  error: string | null;
  onRemove: () => void;
};

function StagedFix({ fix, issue, decision, settled, error, onRemove }: StagedFixProps) {
  const title = issue ? issueTitle(issue) : settled ? 'Already fixed' : 'Checking the problem';
  return (
    <li className={cn('flex gap-2 p-2.5', error !== null && 'bg-status-no-fit-soft')}>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          <DataText>{decision}</DataText>
        </p>
        <Link
          to="/desk"
          search={(current: object) => ({ ...current, issue: fix.issueId })}
          resetScroll={false}
          preload={false}
          className={cn(linkClass, 'font-normal max-lg:inline-block max-lg:py-1')}
        >
          {title}
        </Link>
        {issue?.machine && issue.positionName ? (
          <p className="text-muted-foreground">{issue.machine}</p>
        ) : null}
        {error === null ? null : (
          <p className="mt-1 flex gap-1.5 font-medium text-status-no-fit">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <DataText>{error}</DataText>
          </p>
        )}
      </div>
      <Button variant="ghost" size="icon" className="max-lg:size-11" onClick={onRemove}>
        <XIcon aria-hidden="true" />
        <span className="sr-only">Remove: {title}</span>
      </Button>
    </li>
  );
}

const total = (samples: readonly SampleView[], key: 'appeared' | 'disappeared') =>
  samples.reduce((sum, sample) => sum + sample[key], 0);

/**
 * "At BFB-31000, 6 answers will change. Closes 3 problems." The server counts at one serial for
 * each problem, so the text says which. Two machines made of one lose and gain whole answers.
 */
function effectText({ changedAnswers, resolvedIssueIds, samples }: OutcomeView) {
  const [first] = samples;
  const appeared = total(samples, 'appeared');
  const disappeared = total(samples, 'disappeared');
  const effects = [
    ...(changedAnswers > 0 || appeared + disappeared === 0
      ? [`${count(changedAnswers, 'answer')} will change`]
      : []),
    ...(disappeared > 0 ? [`${count(disappeared, 'answer')} will go away`] : []),
    ...(appeared > 0 ? [`${count(appeared, 'new answer')} will appear`] : []),
  ].join(', ');
  const where = samples.length > 1 ? `the ${samples.length} sample serials` : first?.serialText;
  return `${where ? `At ${where}, ` : ''}${effects}. Closes ${count(resolvedIssueIds.length, 'problem')}.`;
}

function Effect({ preview: { outcome, checking } }: { preview: Preview }) {
  if (!outcome && !checking) return null;
  return (
    <div
      aria-busy={checking}
      className={cn('space-y-1 text-sm tabular-nums transition-opacity', checking && 'opacity-60')}
    >
      {outcome && outcome.createdIssueCount > 0 ? (
        <p className="flex gap-1.5 font-medium text-status-unknown">
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Opens {count(outcome.createdIssueCount, 'new problem')}.
        </p>
      ) : null}
      <p>{outcome ? <DataText>{effectText(outcome)}</DataText> : 'Checking what changes.'}</p>
    </div>
  );
}

/** What the toast said, for as long as it is needed. */
function Saved({ save: { outcome } }: { save: FixesResponse }) {
  const [sample] = outcome.samples;
  return (
    <div className="flex gap-2 text-sm">
      <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-status-fits" />
      <div>
        <p>
          Saved. <DataText>{outcome.message}</DataText>
        </p>
        {sample ? (
          <FitCheckLink sample={sample}>
            {`See ${sample.machine} at ${sample.serialText}`}
          </FitCheckLink>
        ) : null}
      </div>
    </div>
  );
}
