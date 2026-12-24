import { detectIssues } from './issues/detect.ts';
import { buildIndex, push, type Index } from './lookup.ts';
import type { Dataset, Issue } from './types.ts';

/**
 * A dataset together with the issues detected in it and its look-up tables. Everything that
 * answers questions or applies fixes takes this value, so issues always match their dataset.
 * Build it only with `analyse`. It is read-only all the way down: one value serves many requests.
 */
export type Analysed = Readonly<{
  dataset: Dataset;
  /** Sorted by impact (descending), then machine, then id. */
  issues: readonly Issue[];
  issuesById: ReadonlyMap<string, Issue>;
  /** Model record to the issues that name it (in `modelIds`), in queue order. */
  issuesByModel: ReadonlyMap<string, readonly Issue[]>;
  /** `modelId|positionId` to the overlaps and gaps there, in queue order. */
  issuesByPlace: ReadonlyMap<string, readonly Issue[]>;
  index: Index;
}>;

export const placeKey = (modelId: string, positionId: string) => `${modelId}|${positionId}`;

export function analyse(dataset: Dataset): Analysed {
  const index = buildIndex(dataset);
  const issues = detectIssues(dataset, index);
  const issuesByModel = new Map<string, Issue[]>();
  const issuesByPlace = new Map<string, Issue[]>();
  for (const issue of issues) {
    for (const modelId of issue.modelIds) {
      push(issuesByModel, modelId, issue);
      if ((issue.kind === 'overlap' || issue.kind === 'gap') && issue.positionId !== null) {
        push(issuesByPlace, placeKey(modelId, issue.positionId), issue);
      }
    }
  }
  return {
    dataset,
    issues,
    issuesById: new Map(issues.map((i) => [i.id, i])),
    issuesByModel,
    issuesByPlace,
    index,
  };
}
