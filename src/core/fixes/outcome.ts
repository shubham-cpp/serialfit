import type { Analysed } from '../analyse.ts';
import {
  countStatuses,
  diffAnswers,
  roundSerial,
  type AnswerChange,
  type StatusCounts,
} from '../fit/diff.ts';
import { resolveFit } from '../fit/resolve.ts';
import type { Issue } from '../types.ts';

export type Sample = Readonly<{ modelId: string; serial: number }>;

/** A machine and a round serial where the issue shows, to link a Fit check to. */
export function sampleSerial(analysed: Analysed, issue: Issue): Sample | null {
  if (!issue.modelId) return null;
  const model = analysed.index.models.get(issue.modelId);
  const span = issue.span ?? (model ? { from: model.serialFrom, to: model.serialTo } : null);
  return span ? { modelId: issue.modelId, serial: roundSerial(span) } : null;
}

/** Net answer changes at one sample machine and serial, base data against the fixed data. */
export type SampleChange = Readonly<{
  modelId: string;
  serial: number;
  /** Status changes: "N answers changed for <machine> at <serial>" counts these. */
  changed: readonly AnswerChange[];
  /** How many answers only the fixed data has, and only the base data has. */
  appeared: number;
  disappeared: number;
  /** Answer counts by status; null when the machine cannot be resolved on that side. */
  before: StatusCounts | null;
  after: StatusCounts | null;
}>;

/** What a list of fixes does, net, compared with the base data. Ids and counts only. */
export type Outcome = Readonly<{
  /** Base issues the fixed data no longer has. */
  resolvedIssueIds: readonly string[];
  /** Issues only the fixed data has, e.g. gaps after marking two records distinct. */
  createdIssueIds: readonly string[];
  /** One entry per distinct sample of the fixed issues, in fix order. */
  samples: readonly SampleChange[];
}>;

/** Compares `final` with `base` at the given samples (duplicates are dropped). */
export function outcomeOf(base: Analysed, final: Analysed, samples: readonly Sample[]): Outcome {
  const seen = new Set<string>();
  const changes: SampleChange[] = [];
  for (const { modelId, serial } of samples) {
    const key = `${modelId}@${serial}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const was = resolveFit(base, modelId, serial);
    const now = resolveFit(final, modelId, serial);
    const before = was.ok ? was.answers : [];
    const after = now.ok ? now.answers : [];
    changes.push({
      modelId,
      serial,
      ...diffAnswers(before, after),
      before: was.ok ? countStatuses(before) : null,
      after: now.ok ? countStatuses(after) : null,
    });
  }
  return {
    resolvedIssueIds: base.issues.filter((i) => !final.issuesById.has(i.id)).map((i) => i.id),
    createdIssueIds: final.issues.filter((i) => !base.issuesById.has(i.id)).map((i) => i.id),
    samples: changes,
  };
}
