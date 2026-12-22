// The core never writes to data it was given: one analysed value serves many requests.
import { analyse } from './analyse.ts';
import { generateDataset } from './data/generate.ts';
import { positionTimeline, resolveFit, resolvePart } from './fit/resolve.ts';
import { applyFixes } from './fixes/apply.ts';
import { fixOptions } from './fixes/options.ts';
import type { Fix } from './fixes/schema.ts';
import type { Issue } from './types.ts';

/** Freezes plain objects and arrays all the way down (test modules run in strict mode). */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/** Every fix kind that applies to the issue, with the values its options offer first. */
function fixesFor(analysed: ReturnType<typeof analyse>, issue: Issue): Fix[] {
  const options = fixOptions(analysed, issue.id);
  if (!options) throw new Error(`no options for ${issue.id}`);
  const issueId = issue.id;
  switch (options.kind) {
    case 'overlap':
      return [
        { kind: 'interchangeable', issueId },
        ...(options.setBreak
          ? [{ kind: 'set-break' as const, issueId, serial: options.setBreak.max }]
          : []),
      ];
    case 'gap':
      return [
        { kind: 'confirm-no-part', issueId },
        ...options.extend.map((e) => ({ kind: 'extend' as const, issueId, rowId: e.rowId })),
      ];
    case 'broken-chain':
      return [
        { kind: 'unlink', issueId },
        ...options.candidates.map((c) => ({ kind: 'replace' as const, issueId, partId: c.partId })),
      ];
    case 'duplicate-model':
      return [
        { kind: 'distinct', issueId },
        ...issue.modelIds.map((id) => ({ kind: 'merge' as const, issueId, keepModelId: id })),
      ];
  }
}

test('analyse, applyFixes and the resolvers run on deep-frozen data', () => {
  const dataset = deepFreeze(generateDataset().dataset);
  const base = analyse(dataset);
  deepFreeze(base.issues);
  const fixes = base.issues.flatMap((issue) => fixesFor(base, issue));
  expect(new Set(fixes.map((f) => f.kind)).size).toBe(8);

  for (const fix of fixes) {
    const result = applyFixes(base, [fix]);
    if (!result.ok) continue; // a candidate may be refused; it must not throw
    deepFreeze(result.analysed.dataset);
    deepFreeze(result.outcome);
  }
  const all = applyFixes(
    base,
    base.issues
      // Merge (the last duplicate fix), not distinct: distinct opens gaps.
      .map((issue) => fixesFor(base, issue).at(issue.kind === 'duplicate-model' ? -1 : 0))
      .filter((f) => f !== undefined),
  );
  if (!all.ok) throw new Error(all.error.message);
  expect(all.analysed.issues).toEqual([]);

  for (const analysed of [base, all.analysed]) {
    for (const model of dataset.models) {
      for (const serial of [model.serialFrom, model.serialTo]) {
        const fit = deepFreeze(resolveFit(analysed, model.id, serial));
        if (!fit.ok) continue;
        for (const answer of fit.answers.slice(0, 5)) {
          if (answer.partId) resolvePart(analysed, answer.partId, model.id, serial);
          if (answer.positionId) positionTimeline(analysed, model.id, answer.positionId);
        }
      }
    }
    for (const issue of analysed.issues) fixOptions(analysed, issue.id);
  }
});
