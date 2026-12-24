import { placeKey, type Analysed } from '../analyse.ts';
import { chainId } from '../issues/ids.ts';
import { byText, groupOf, push, rangeOf, rowsOfModel } from '../lookup.ts';
import type {
  FitAnswer,
  FitEvidence,
  FitmentRow,
  InputError,
  Issue,
  Model,
  Part,
  Span,
} from '../types.ts';
import { walkChain } from './chain.ts';
import { checkSpan, findModel } from './serial.ts';

export type FitResult =
  | Readonly<{ ok: true; model: Model; serial: number; answers: readonly FitAnswer[] }>
  | Readonly<{ ok: false; error: InputError }>;

export type Timeline = Readonly<{
  modelId: string;
  positionId: string;
  span: Span;
  rows: readonly FitmentRow[];
  overlaps: readonly (Span & Readonly<{ issueId: string }>)[];
  gaps: readonly (Span & Readonly<{ issueId: string }>)[];
  noPart: readonly Span[];
  interchangeable: readonly Span[];
}>;

export type PartResult =
  | Readonly<{
      ok: true;
      model: Model;
      serial: number;
      part: Part;
      answer: FitAnswer;
      /** The fitted part this one replaces, when the answer is taken from it. */
      sourcePartId: string | null;
      timeline: Timeline | null;
    }>
  | Readonly<{ ok: false; error: InputError }>;

const covers = (span: Span | null, serial: number) =>
  span !== null && serial >= span.from && serial <= span.to;

function lookUp(analysed: Analysed, modelId: string, serial: number) {
  const model = findModel(analysed.dataset, modelId);
  if (!model) {
    return {
      ok: false as const,
      error: {
        code: 'unknown-model' as const,
        message: 'This machine is not in the catalogue.',
        span: null,
      },
    };
  }
  const checked = checkSpan(model, serial);
  return checked.ok ? { ok: true as const, model } : checked;
}

/**
 * Every part in every position where it has fitment on the machine (on any of its records), sorted
 * into Fits, Replaced, No fit and Unknown for one serial. A part used on both sides has two
 * answers, because the records of one side can be in doubt while the other side is clear. Adds
 * one Unknown per gap that has no part next to it. Sorted by position, then part. See
 * docs/domain.md for the rules.
 */
export function resolveFit(analysed: Analysed, modelId: string, serial: number): FitResult {
  const found = lookUp(analysed, modelId, serial);
  if (!found.ok) return found;
  const { model } = found;
  const { dataset: ds, index, issuesById, issuesByModel, issuesByPlace } = analysed;
  const group = groupOf(index, model.id);
  const byPlace = new Map<string, FitmentRow[]>();
  for (const id of group) {
    for (const row of rowsOfModel(index, id)) push(byPlace, `${row.positionId}|${row.partId}`, row);
  }
  const exists = (id: string) => index.parts.has(id);
  const positionName = (id: string | null) =>
    id === null ? null : (index.positions.get(id)?.name ?? id);
  const issueAt = (kind: Issue['kind'], positionId: string) =>
    (issuesByPlace.get(placeKey(model.id, positionId)) ?? []).filter(
      (i) => i.kind === kind && covers(i.span, serial),
    );
  const duplicatesOf = (id: string) =>
    (issuesByModel.get(id) ?? []).filter((i) => i.kind === 'duplicate-model');

  const answers = [...byPlace.values()].flatMap((rows): FitAnswer[] => {
    const [first] = rows;
    return first ? [answerFor(first.partId, first.positionId, rows)] : [];
  });

  function answerFor(partId: string, positionId: string, rows: readonly FitmentRow[]): FitAnswer {
    const own = rows.filter((r) => r.modelId === model.id);
    // The replacement chain is evidence for every answer (the part page reads it for replacements).
    const walk = walkChain(index.links, exists, partId);
    const answer = (
      status: FitAnswer['status'],
      reason: FitAnswer['reason'],
      evidence: Partial<FitEvidence> = {},
    ): FitAnswer => ({
      partId,
      positionId,
      positionName: positionName(positionId),
      status,
      reason,
      evidence: {
        rows,
        chain: walk.chain.length > 1 ? walk.chain : [],
        issueId: null,
        noPart: null,
        interchangeable: null,
        ...evidence,
      },
    });

    const covering = own.find((r) => covers(rangeOf(r), serial));
    if (covering) {
      const conflict = issueAt('overlap', positionId).find((i) => i.partIds.includes(partId));
      if (conflict) return answer('unknown', 'conflict', { issueId: conflict.id });
      if (walk.brokenAt !== null) {
        return answer('unknown', 'broken-chain', { issueId: chainId(walk.brokenAt) });
      }
      if (walk.chain.length > 1) {
        const linkFrom = walk.chain.at(-2) ?? partId;
        const bad = issuesById.get(chainId(linkFrom));
        if (
          bad?.cause === 'final-does-not-fit' &&
          bad.partIds.includes(partId) &&
          bad.modelIds.includes(group[0] ?? '')
        ) {
          return answer('unknown', 'broken-chain', { issueId: bad.id });
        }
        return answer('replaced', 'superseded');
      }
      const confirmed = ds.interchangeable.find(
        (x) =>
          group.includes(x.modelId) &&
          x.positionId === positionId &&
          x.partIds.includes(partId) &&
          covers(rangeOf(x), serial),
      );
      if (confirmed) return answer('fits', 'interchangeable', { interchangeable: confirmed });
      return answer('fits', 'in-range');
    }

    const twinRow = rows.find((r) => r.modelId !== model.id && covers(rangeOf(r), serial));
    if (twinRow) {
      const pairs = duplicatesOf(twinRow.modelId);
      const dup = pairs.find((i) => i.modelIds.includes(model.id)) ?? pairs[0];
      return answer('unknown', 'duplicate-model', { issueId: dup?.id ?? null });
    }

    const gap = issueAt('gap', positionId)[0];
    if (gap && rows.some((r) => gap.fitmentIds.includes(r.id))) {
      return answer('unknown', 'gap', { issueId: gap.id });
    }
    const noPart = ds.noPart.find(
      (n) => group.includes(n.modelId) && n.positionId === positionId && covers(rangeOf(n), serial),
    );
    if (noPart) return answer('no-fit', 'no-part-confirmed', { noPart });
    return answer('no-fit', 'out-of-range');
  }

  // A gap with no part next to it still needs an answer: the position itself is Unknown.
  for (const gap of issuesByModel.get(model.id) ?? []) {
    if (gap.kind === 'gap' && gap.fitmentIds.length === 0 && covers(gap.span, serial)) {
      answers.push({
        partId: null,
        positionId: gap.positionId,
        positionName: positionName(gap.positionId),
        status: 'unknown',
        reason: 'gap',
        evidence: {
          rows: [],
          chain: [],
          issueId: gap.id,
          noPart: null,
          interchangeable: null,
        },
      });
    }
  }

  answers.sort(
    (a, b) =>
      byText(a.positionId ?? '', b.positionId ?? '') || byText(a.partId ?? '', b.partId ?? ''),
  );
  return { ok: true, model, serial, answers };
}

const VIA_ORDER: FitAnswer['status'][] = ['replaced', 'unknown', 'no-fit', 'fits'];
/** A part in several positions: a doubt in one of them is never hidden behind another's answer. */
const PLACE_ORDER: FitAnswer['status'][] = ['unknown', 'replaced', 'fits', 'no-fit'];

/** The part's own answer among `answers`, or the one it takes from a part that leads to it. */
function answerOf(partId: string, answers: readonly FitAnswer[]) {
  const best = (found: readonly FitAnswer[], order: readonly FitAnswer['status'][]) =>
    found.toSorted((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0];
  const own = best(
    answers.filter((a) => a.partId === partId),
    PLACE_ORDER,
  );
  if (own) return { answer: own, sourcePartId: null };
  const via = best(
    answers.filter((a) => a.evidence.chain.slice(1).includes(partId)),
    VIA_ORDER,
  );
  if (!via) return null;
  const rest = via.evidence.chain.slice(via.evidence.chain.indexOf(partId));
  const answer: FitAnswer =
    via.status !== 'replaced'
      ? { ...via, partId }
      : rest.length === 1
        ? { ...via, partId, status: 'fits', reason: 'replacement' }
        : { ...via, partId, evidence: { ...via.evidence, chain: rest } };
  return { answer, sourcePartId: via.partId };
}

/**
 * One part on one machine at one serial, for the part page. A part in several positions answers for
 * `positionId`; when that is null, or the part has nothing to do with it, Unknown comes first. A
 * replacement part with no fitment of its own takes its answer from the part it replaces (Replaced
 * first, then Unknown, then No fit, when several fitted parts lead to it). Includes the timeline of
 * its position.
 */
export function resolvePart(
  analysed: Analysed,
  partId: string,
  modelId: string,
  serial: number,
  positionId: string | null = null,
): PartResult {
  const part = analysed.index.parts.get(partId);
  if (!part) {
    return {
      ok: false,
      error: { code: 'unknown-part', message: 'This part is not in the catalogue.', span: null },
    };
  }
  const fit = resolveFit(analysed, modelId, serial);
  if (!fit.ok) return fit;

  const here = fit.answers.filter((a) => a.positionId === positionId);
  const { answer, sourcePartId } = answerOf(partId, here) ??
    answerOf(partId, fit.answers) ?? {
      answer: {
        partId,
        positionId: null,
        positionName: null,
        status: 'no-fit',
        reason: 'no-fitment',
        evidence: { rows: [], chain: [], issueId: null, noPart: null, interchangeable: null },
      } satisfies FitAnswer,
      sourcePartId: null,
    };

  const timeline = answer.positionId
    ? positionTimeline(analysed, fit.model.id, answer.positionId)
    : null;
  return { ok: true, model: fit.model, serial, part, answer, sourcePartId, timeline };
}

/** Every range for one position on one machine, with its overlap, gap and no-part zones. */
export function positionTimeline(
  analysed: Analysed,
  modelId: string,
  positionId: string,
): Timeline | null {
  const { dataset: ds, index, issuesByPlace } = analysed;
  const model = findModel(ds, modelId);
  if (!model) return null;
  const group = groupOf(index, model.id);
  const zones = (kind: Issue['kind']) =>
    (issuesByPlace.get(placeKey(model.id, positionId)) ?? [])
      .filter((i) => i.kind === kind)
      .flatMap((i) => (i.span ? [{ ...i.span, issueId: i.id }] : []))
      .toSorted((a, b) => a.from - b.from);
  const mine = <T extends Readonly<{ modelId: string; positionId: string }>>(list: readonly T[]) =>
    list.filter((x) => group.includes(x.modelId) && x.positionId === positionId);
  return {
    modelId: model.id,
    positionId,
    span: { from: model.serialFrom, to: model.serialTo },
    rows: mine(ds.fitment).toSorted((a, b) => a.serialFrom - b.serialFrom),
    overlaps: zones('overlap'),
    gaps: zones('gap'),
    noPart: mine(ds.noPart).map(rangeOf),
    interchangeable: mine(ds.interchangeable).map(rangeOf),
  };
}
