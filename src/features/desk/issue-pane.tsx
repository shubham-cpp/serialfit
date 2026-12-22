import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { ApiError } from '@/api-client/client';
import { issueQuery } from '@/api-client/queries';
import type { IssueView, OutcomeView } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { Fix } from '@/core/client';
import { cn } from '@/lib/utils';
import { Evidence } from './evidence';
import { FitCheckLink } from './fit-check-link';
import { FixForm } from './fix-form';
import { impactText, issueTitle } from './issue-card';
import { OutcomeDiff } from './outcome-diff';
import type { Preview } from './use-preview';

type IssuePaneProps = {
  issueId: string;
  /** The issue as the queue has it, to name the pane before its detail is in. */
  row: IssueView | null;
  /** The visitor opened it from this page: move the focus here. */
  takeFocus: boolean;
  staged: Fix | null;
  onStage: (fix: Fix) => string | null;
  onUnstage: () => void;
  preview: Preview;
  /** To the next problem: offered once this one is staged, or when it is not in the queue. */
  action: ReactNode;
  /** To the staged fixes, on screens where they are below this pane. */
  toStaged: ReactNode;
};

/** One problem: what the records say, the fixes on offer, and what the staged ones change. */
export function IssuePane({
  issueId,
  row,
  takeFocus,
  staged,
  onStage,
  onUnstage,
  preview,
  action,
  toStaged,
}: IssuePaneProps) {
  const { data, error, refetch } = useQuery(issueQuery(issueId));
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) titleRef.current?.focus();
  }, [takeFocus]);

  const issue = data?.issue ?? row;
  const gone = error instanceof ApiError && error.code === 'issue-not-found';
  return (
    <section aria-labelledby="issue-title" className="space-y-5 rounded-lg border bg-card p-4">
      <div className="space-y-1">
        <h2
          ref={titleRef}
          id="issue-title"
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          {gone ? 'Problem not found' : issue ? issueTitle(issue) : 'Loading the problem'}
        </h2>
        {issue && !gone ? (
          <p className="text-sm">
            <DataText>{issue.summary}</DataText>{' '}
            <span className="text-muted-foreground">{impactText(issue)}</span>
          </p>
        ) : null}
      </div>
      {gone ? (
        <>
          <p className="text-sm">It is not in the queue. It may be fixed already.</p>
          {action}
        </>
      ) : data ? (
        <>
          <Evidence detail={data} />
          {data.sample ? (
            <FitCheckLink sample={data.sample}>
              {`See the fit check for ${data.sample.machine} at ${data.sample.serialText}`}
            </FitCheckLink>
          ) : null}
          <div className="border-t pt-4">
            <FixForm
              key={issueId}
              detail={data}
              staged={staged}
              onStage={onStage}
              onUnstage={onUnstage}
              next={action}
            />
            {staged ? toStaged : null}
          </div>
          {staged ? (
            <section aria-labelledby="preview-title" className="space-y-2 border-t pt-4">
              <h3 id="preview-title" className="text-base font-semibold">
                Before and after saving
              </h3>
              {preview.outcome ? (
                <div
                  aria-busy={preview.checking}
                  className={cn('transition-opacity', preview.checking && 'opacity-60')}
                >
                  <SampleDiff outcome={preview.outcome} sample={data.sample} staged={staged} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {preview.error ? 'Not known. See the staged fixes.' : 'Checking the answers.'}
                </p>
              )}
            </section>
          ) : null}
        </>
      ) : error ? (
        <ErrorState
          title="This problem did not load"
          titleAs="h2"
          error={error}
          onRetry={() => void refetch()}
          action={action}
        />
      ) : (
        // As high as the screen where the staged fixes are below it: they must not show and then jump.
        <div className="space-y-3 max-xl:min-h-dvh">
          <p role="status" className="text-sm text-muted-foreground">
            Loading the records.
          </p>
          <div aria-hidden="true" className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      )}
    </section>
  );
}

type SampleDiffProps = {
  outcome: OutcomeView;
  sample: Readonly<{ modelId: string; serial: number }> | null;
  staged: Fix;
};

function SampleDiff({ outcome, sample, staged }: SampleDiffProps) {
  // After a merge the machine goes by the record that is kept.
  const modelId = staged.kind === 'merge' ? staged.keepModelId : sample?.modelId;
  const own = outcome.samples.find((s) => s.modelId === modelId && s.serial === sample?.serial);
  // Another staged merge can rename this machine too: with one sample, it is still this one.
  const shown = own ?? (outcome.samples.length === 1 ? outcome.samples[0] : null);
  return shown ? (
    <OutcomeDiff sample={shown} />
  ) : (
    <p className="text-sm">See the staged fixes for what changes.</p>
  );
}
