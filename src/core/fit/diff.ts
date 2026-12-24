import type { FitAnswer, FitStatus, Span } from '../types.ts';

/** Identifies an answer across two answer lists: its position and part (no part: a gap answer). */
export const answerKey = (a: FitAnswer) => `${a.positionId ?? ''}|${a.partId ?? ''}`;

/** An answer whose status changed. Ids and statuses only: the caller has the answers. */
export type AnswerChange = Readonly<{
  partId: string | null;
  positionId: string | null;
  before: FitStatus;
  after: FitStatus;
}>;

export type AnswerDiff = Readonly<{
  /** Answers present on both sides whose status changed. This is what "answers changed" counts. */
  changed: readonly AnswerChange[];
  /** How many answers are only on the after side (e.g. a gap with no part opened). */
  appeared: number;
  /** How many answers are only on the before side (e.g. a merged record's parts). */
  disappeared: number;
}>;

/** Status changes between two answer lists for the same machine and serial. */
export function diffAnswers(before: readonly FitAnswer[], after: readonly FitAnswer[]): AnswerDiff {
  const was = new Map(before.map((a) => [answerKey(a), a]));
  const now = new Map(after.map((a) => [answerKey(a), a]));
  const changed: [string, AnswerChange][] = [];
  for (const [key, a] of now) {
    const b = was.get(key);
    if (b && b.status !== a.status) {
      changed.push([
        key,
        { partId: a.partId, positionId: a.positionId, before: b.status, after: a.status },
      ]);
    }
  }
  return {
    changed: changed.toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([, change]) => change),
    appeared: after.filter((a) => !was.has(answerKey(a))).length,
    disappeared: before.filter((a) => !now.has(answerKey(a))).length,
  };
}

export type StatusCounts = Record<FitStatus, number>;

/** The order every list and sort puts statuses in. */
export const STATUS_ORDER: readonly FitStatus[] = ['fits', 'replaced', 'no-fit', 'unknown'];

export function countStatuses(answers: readonly Readonly<{ status: FitStatus }>[]): StatusCounts {
  const counts: StatusCounts = { fits: 0, replaced: 0, 'no-fit': 0, unknown: 0 };
  for (const a of answers) counts[a.status] += 1;
  return counts;
}

/** A round serial inside the span: the multiple of 1000 (else 100, else 10) nearest its middle. */
export function roundSerial(span: Span): number {
  const middle = (span.from + span.to) / 2;
  for (const step of [1000, 100, 10]) {
    const first = Math.ceil(span.from / step) * step;
    if (first > span.to) continue;
    const last = Math.floor(span.to / step) * step;
    const near = Math.round(middle / step) * step;
    return Math.min(last, Math.max(first, near));
  }
  return Math.floor(middle);
}
