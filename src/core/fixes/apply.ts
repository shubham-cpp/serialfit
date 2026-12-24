import { analyse, type Analysed } from '../analyse.ts';
import type { Dataset, FitmentRow, Issue, IssueKind } from '../types.ts';
import { formatSpan } from '../fit/serial.ts';
import { rowsOfPart } from '../lookup.ts';
import { outcomeOf, sampleSerial, type Outcome, type Sample } from './outcome.ts';
import type { Fix } from './schema.ts';

export type FixError = Readonly<{
  code:
    | 'issue-not-found'
    | 'wrong-fix-kind'
    | 'serial-outside-span'
    | 'contained-range'
    | 'row-not-adjacent'
    | 'part-not-found'
    | 'wrong-replacement'
    | 'chain-still-broken'
    | 'model-not-in-issue';
  message: string;
}>;

export type FixResult = { ok: true; analysed: Analysed } | { ok: false; error: FixError };
export type ApplyResult =
  | { ok: true; analysed: Analysed; outcome: Outcome }
  | {
      ok: false;
      /** Position of the first invalid fix in the list. */
      index: number;
      error: FixError;
      /** The data after the valid fixes before it. */
      analysed: Analysed;
    };

const FIXES_FOR: Record<Fix['kind'], IssueKind> = {
  'set-break': 'overlap',
  interchangeable: 'overlap',
  extend: 'gap',
  'confirm-no-part': 'gap',
  replace: 'broken-chain',
  unlink: 'broken-chain',
  merge: 'duplicate-model',
  distinct: 'duplicate-model',
};

const KIND_TEXT: Record<IssueKind, string> = {
  overlap: 'an overlap',
  gap: 'a gap',
  'broken-chain': 'a broken replacement chain',
  'duplicate-model': 'a duplicate machine',
};

type Step = { ok: true; dataset: Dataset } | { ok: false; error: FixError };

const fail = (code: FixError['code'], message: string): { ok: false; error: FixError } => ({
  ok: false,
  error: { code, message },
});

/**
 * Applies fixes in order; `base` is never changed. Each fix is checked against the data as it
 * stands after the fixes before it. Stops at the first invalid fix and returns the data after the
 * fixes before it. On success, `outcome` says what the whole list does compared with `base`, so
 * the same call serves saving and previewing a staged list.
 */
export function applyFixes(base: Analysed, fixes: readonly Fix[]): ApplyResult {
  let analysed = base;
  const samples: Sample[] = [];
  for (const [index, fix] of fixes.entries()) {
    const issue = analysed.issuesById.get(fix.issueId);
    const result = applyFix(analysed, fix);
    if (!result.ok) return { ok: false, index, error: result.error, analysed };
    const sample = issue ? sampleSerial(analysed, issue) : null;
    if (sample) samples.push(sample);
    analysed = result.analysed;
  }
  return { ok: true, analysed, outcome: outcomeOf(base, analysed, samples) };
}

/** One fix. Returns the new data, analysed. */
export function applyFix(analysed: Analysed, fix: Fix): FixResult {
  const issue = analysed.issuesById.get(fix.issueId);
  if (!issue) {
    return fail('issue-not-found', 'This issue no longer exists. It may be fixed already.');
  }
  if (FIXES_FOR[fix.kind] !== issue.kind) {
    return fail('wrong-fix-kind', `This fix does not apply to ${KIND_TEXT[issue.kind]}.`);
  }
  const step = change(analysed, issue, fix);
  if (!step.ok) return step;
  const next = analyse(step.dataset);
  // A replacement must mend the chain for every part that ran into the bad link.
  const stillBroken = () =>
    next.issues.some(
      (i) => i.kind === 'broken-chain' && i.partIds.some((p) => issue.partIds.includes(p)),
    );
  if (fix.kind === 'replace' && stillBroken()) {
    return fail('chain-still-broken', 'That replacement still leads to a broken chain.');
  }
  return { ok: true, analysed: next };
}

/** The serials a set-break may use: both ranges keep at least one serial. */
export function breakLimits(
  lo: FitmentRow,
  hi: FitmentRow,
): Readonly<{ min: number; max: number }> {
  return {
    min: Math.max(lo.serialFrom + 1, hi.serialFrom),
    max: Math.min(lo.serialTo + 1, hi.serialTo),
  };
}

/** Why `partId` cannot replace the broken link of `issue`, or null when it can. */
export function replacementProblem(
  analysed: Analysed,
  issue: Issue,
  partId: string,
): FixError | null {
  const { parts, incoming } = analysed.index;
  const linkFrom = issue.id.slice('bc.'.length);
  const target = parts.get(partId);
  if (!target || partId === linkFrom) {
    return { code: 'part-not-found', message: 'Choose an existing part other than this one.' };
  }
  if (target.component !== parts.get(linkFrom)?.component) {
    return { code: 'wrong-replacement', message: 'A replacement must be the same kind of part.' };
  }
  if (rowsOfPart(analysed.index, partId).length > 0) {
    return {
      code: 'wrong-replacement',
      message:
        'That part has fitment of its own. Choose a part that takes its fitment from this one.',
    };
  }
  if ((incoming.get(partId) ?? []).some((id) => id !== linkFrom)) {
    return { code: 'wrong-replacement', message: 'That part already replaces another part.' };
  }
  return null;
}

function change(analysed: Analysed, issue: Issue, fix: Fix): Step {
  const ds = analysed.dataset;
  const row = (id: string | undefined) =>
    id === undefined ? undefined : analysed.index.rows.get(id);
  const updateRows = (changes: Map<string, Partial<FitmentRow>>) =>
    ds.fitment.map((r) => {
      const update = changes.get(r.id);
      return update ? { ...r, ...update } : r;
    });

  switch (fix.kind) {
    case 'set-break': {
      const [lo, hi] = issue.fitmentIds.map(row);
      if (!lo || !hi) return fail('issue-not-found', 'The overlapping rows are gone.');
      if (hi.serialTo < lo.serialTo) {
        return fail(
          'contained-range',
          'One range sits inside the other, so a break would drop serials. Mark the parts as interchangeable, or fix the ranges.',
        );
      }
      const { min, max } = breakLimits(lo, hi);
      if (fix.serial < min || fix.serial > max) {
        const model = issue.modelId ? analysed.index.models.get(issue.modelId) : undefined;
        const span = { from: min, to: max };
        const text = model ? formatSpan(model, span) : `${String(min)} to ${String(max)}`;
        return fail('serial-outside-span', `Choose a break from ${text}.`);
      }
      const changes = new Map([
        [lo.id, { serialTo: fix.serial - 1 }],
        [hi.id, { serialFrom: fix.serial }],
      ]);
      return { ok: true, dataset: { ...ds, fitment: updateRows(changes) } };
    }
    case 'interchangeable': {
      const [a = '', b = ''] = issue.partIds;
      const { modelId, positionId, span } = issue;
      if (!modelId || !positionId || !span) {
        return fail('issue-not-found', 'This overlap has no position.');
      }
      const record = {
        modelId,
        positionId,
        // SAFETY: two strings, in a tuple.
        partIds: [a, b] as [string, string],
        serialFrom: span.from,
        serialTo: span.to,
      };
      return { ok: true, dataset: { ...ds, interchangeable: [...ds.interchangeable, record] } };
    }
    case 'extend': {
      const span = issue.span;
      const target = row(fix.rowId);
      if (!span || !target || !issue.fitmentIds.includes(target.id)) {
        return fail('row-not-adjacent', 'Pick a range that touches the gap.');
      }
      const update =
        target.serialTo === span.from - 1 ? { serialTo: span.to } : { serialFrom: span.from };
      return { ok: true, dataset: { ...ds, fitment: updateRows(new Map([[target.id, update]])) } };
    }
    case 'confirm-no-part': {
      const { modelId, positionId, span } = issue;
      if (!modelId || !positionId || !span) {
        return fail('issue-not-found', 'This gap has no position.');
      }
      const record = { modelId, positionId, serialFrom: span.from, serialTo: span.to };
      return { ok: true, dataset: { ...ds, noPart: [...ds.noPart, record] } };
    }
    case 'replace':
    case 'unlink': {
      const linkFrom = issue.id.slice('bc.'.length);
      const others = ds.supersessions.filter((s) => s.partId !== linkFrom);
      if (fix.kind === 'unlink') return { ok: true, dataset: { ...ds, supersessions: others } };
      const problem = replacementProblem(analysed, issue, fix.partId);
      if (problem) return { ok: false, error: problem };
      return {
        ok: true,
        dataset: {
          ...ds,
          supersessions: [...others, { partId: linkFrom, replacedBy: fix.partId }],
        },
      };
    }
    case 'merge': {
      const drop = issue.modelIds.find((id) => id !== fix.keepModelId);
      if (!issue.modelIds.includes(fix.keepModelId) || !drop) {
        return fail('model-not-in-issue', 'Keep one of the two model records in this issue.');
      }
      const keep = fix.keepModelId;
      const move = <T extends { modelId: string }>(item: T): T =>
        item.modelId === drop ? { ...item, modelId: keep } : item;
      return {
        ok: true,
        dataset: {
          ...ds,
          models: ds.models.filter((m) => m.id !== drop),
          fitment: ds.fitment.map(move),
          noPart: ds.noPart.map(move),
          interchangeable: ds.interchangeable.map(move),
          aliases: [...ds.aliases.map(move), { aliasId: drop, modelId: keep }],
        },
      };
    }
    case 'distinct': {
      const [a = '', b = ''] = issue.modelIds;
      return { ok: true, dataset: { ...ds, distinct: [...ds.distinct, { modelIds: [a, b] }] } };
    }
  }
}
