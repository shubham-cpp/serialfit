/**
 * Projections: the fields each screen needs, copied into new objects. A response never hands out
 * an object from the analysed data, which many visitors share. All wording a screen shows about
 * the data (the `why` of an answer, the toast) is built here, so the browser holds no domain text.
 */
import type {
  DuplicateView,
  EvidenceView,
  FitItem,
  IssueResponse,
  IssueView,
  ModelView,
  OutcomeView,
  PartRef,
  PartSummary,
  PartView,
  RecordRef,
  SampleRef,
  TimelineView,
} from '../src/api-client/types.ts';
import {
  answerKey,
  findModel,
  formatSerial,
  formatSpan,
  machineName,
  type Analysed,
  type FitAnswer,
  type FixOptions,
  type Issue,
  type Model,
  type Outcome,
  type Part,
  type Span,
  type Timeline,
} from '../src/core/index.ts';

export function modelView(analysed: Analysed, model: Model): ModelView {
  return {
    id: model.id,
    makeId: model.makeId,
    make: analysed.index.makes.get(model.makeId)?.name ?? '',
    name: model.name,
    family: model.family,
    serialPrefix: model.serialPrefix,
    serialFrom: model.serialFrom,
    serialTo: model.serialTo,
  };
}

const recordRef = (analysed: Analysed, modelId: string): RecordRef => ({
  modelId,
  machine: machineName(analysed.index, modelId),
});

export const partRef = (analysed: Analysed, id: string): PartRef => ({
  id,
  partNumber: analysed.index.parts.get(id)?.partNumber ?? null,
});

const partSummary = (part: Part): PartSummary => ({
  id: part.id,
  partNumber: part.partNumber,
  name: part.name,
  stock: part.stock,
  price: part.price,
  currency: part.currency,
});

/** The machine and serial an answer is for. */
export type AnswerContext = Readonly<{ analysed: Analysed; model: Model; serial: number }>;

const MAX_RANGES_IN_TEXT = 3;

/** "BFB-10000 to BFB-19999 and BFB-25000 to BFB-29999", at most three ranges. */
function spansText(model: Model, spans: readonly Span[]): string {
  const texts = spans.slice(0, MAX_RANGES_IN_TEXT).map((s) => formatSpan(model, s));
  const more = spans.length - texts.length;
  if (more > 0) return `${texts.join(', ')} and ${String(more)} more`;
  return texts.length > 1
    ? `${texts.slice(0, -1).join(', ')} and ${texts.at(-1) ?? ''}`
    : (texts[0] ?? '');
}

const CHAIN_WHY: Record<Exclude<Issue['cause'], null>, string> = {
  'missing-target': 'This part was replaced, but its replacement is missing from the catalogue.',
  loop: 'The replacement records for this part go round in a loop.',
  'final-does-not-fit':
    'This part was replaced, but its final replacement is recorded for another position.',
};

/** One sentence: why this answer, with prefixed serials and part numbers. */
function whyOf(
  { analysed, model, serial }: AnswerContext,
  answer: FitAnswer,
  issue: Issue | null,
): string {
  const { rows, chain, noPart, interchangeable } = answer.evidence;
  const number = (id: string | undefined) =>
    (id && analysed.index.parts.get(id)?.partNumber) ?? 'a part not in the catalogue';
  const own = rows.filter((r) => r.modelId === model.id);
  const ranges = (list: typeof rows) =>
    spansText(
      model,
      list.map((r) => ({ from: r.serialFrom, to: r.serialTo })),
    );
  const zone = issue?.span ? formatSpan(model, issue.span) : 'these serials';
  /** A machine entered twice: this record does not have the part, and the other one does. */
  const onlyOnTwin = () => {
    const name = findModel(analysed.dataset, rows[0]?.modelId ?? '')?.name ?? 'the other record';
    return `Listed only on ${name}, for ${ranges(rows)}.`;
  };
  switch (answer.reason) {
    case 'in-range':
      return `Fits serials ${ranges(own.filter((r) => r.serialFrom <= serial && serial <= r.serialTo))}.`;
    case 'interchangeable':
      return interchangeable
        ? `Fits. Confirmed as interchangeable with another part for ${formatSpan(model, { from: interchangeable.serialFrom, to: interchangeable.serialTo })}.`
        : 'Fits. Confirmed as interchangeable with another part.';
    case 'superseded':
      return `Replaced by ${number(chain.at(-1))}. Order that part instead.`;
    case 'replacement':
      return `Fits as the replacement for ${number(chain[0])}.`;
    case 'out-of-range':
      return own.length > 0 ? `Fits serials ${ranges(own)} only.` : onlyOnTwin();
    case 'no-part-confirmed':
      return noPart
        ? `No part is fitted at ${formatSpan(model, { from: noPart.serialFrom, to: noPart.serialTo })}. A data steward confirmed it.`
        : 'No part is fitted here. A data steward confirmed it.';
    case 'no-fitment':
      return 'Not listed for this machine.';
    case 'conflict':
      return `Two parts are listed for ${zone}, so the records do not say which one fits.`;
    case 'gap': {
      if (rows.length === 0) return `Nothing is recorded for ${zone} in this position.`;
      // Where this part's records stop and start around the gap.
      const last = rows.find((r) => r.serialTo + 1 === issue?.span?.from);
      const next = rows.find((r) => r.serialFrom - 1 === issue?.span?.to);
      const known = [
        last ? `up to ${formatSerial(model, last.serialTo)}` : null,
        next ? `from ${formatSerial(model, next.serialFrom)}` : null,
      ].filter((text) => text !== null);
      return `Recorded ${known.join(' and ')}. Nothing is recorded for ${zone}, so it may or may not fit.`;
    }
    case 'broken-chain':
      return issue?.cause
        ? CHAIN_WHY[issue.cause]
        : 'The replacement records for this part are broken.';
    case 'duplicate-model':
      return onlyOnTwin();
  }
}

function evidenceView(context: AnswerContext, answer: FitAnswer): EvidenceView {
  const { analysed, model } = context;
  const { rows, chain, issueId, noPart, interchangeable } = answer.evidence;
  const issue = issueId ? (analysed.issuesById.get(issueId) ?? null) : null;
  const twinRow = rows.every((r) => r.modelId !== model.id) ? rows[0] : undefined;
  // The link that closes a loop leads back to a part already in the chain.
  const loopTo = issue?.cause === 'loop' ? analysed.index.links.get(chain.at(-1) ?? '') : undefined;
  const final = answer.status === 'replaced' ? analysed.index.parts.get(chain.at(-1) ?? '') : null;
  return {
    why: whyOf(context, answer, issue),
    ranges: rows.map((r) => ({ modelId: r.modelId, from: r.serialFrom, to: r.serialTo })),
    chain: chain.length > 1 ? chain.map((id) => partRef(analysed, id)) : [],
    loopTo: loopTo ? partRef(analysed, loopTo) : null,
    replacement: final ? partSummary(final) : null,
    issueId,
    otherRecord: twinRow ? recordRef(analysed, twinRow.modelId) : null,
    noPart: noPart ? { from: noPart.serialFrom, to: noPart.serialTo } : null,
    interchangeable: interchangeable
      ? { from: interchangeable.serialFrom, to: interchangeable.serialTo }
      : null,
  };
}

/** A machine entered twice: one notice for every answer that is Unknown because of it. */
export function duplicateView(
  { analysed, model }: AnswerContext,
  answers: readonly FitAnswer[],
): DuplicateView | null {
  const unknown = answers.filter((a) => a.reason === 'duplicate-model');
  const issueId = unknown[0]?.evidence.issueId;
  if (!issueId) return null;
  const names = (analysed.issuesById.get(issueId)?.modelIds ?? [model.id]).map(
    (id) => findModel(analysed.dataset, id)?.name ?? id,
  );
  return {
    issueId,
    message:
      `This machine is entered twice, as ${names.join(' and ')}. ` +
      `That makes ${answerCount(unknown.length)} Unknown.`,
  };
}

/** No fit: the part the records do list for this position and serial, when there is only one. */
export function recordedPart(
  analysed: Analysed,
  answer: FitAnswer,
  timeline: Timeline | null,
  serial: number,
): PartRef | null {
  if (answer.status !== 'no-fit' || !timeline) return null;
  const ids = new Set(
    timeline.rows
      .filter(
        (r) => r.modelId === timeline.modelId && r.serialFrom <= serial && serial <= r.serialTo,
      )
      .map((r) => r.partId),
  );
  const [only] = ids;
  return ids.size === 1 && only !== undefined ? partRef(analysed, only) : null;
}

export function fitItem(context: AnswerContext, answer: FitAnswer): FitItem {
  const { analysed } = context;
  const part = answer.partId ? analysed.index.parts.get(answer.partId) : undefined;
  return {
    key: answerKey(answer),
    partId: answer.partId,
    partNumber: part?.partNumber ?? null,
    partName: part?.name ?? null,
    categoryId: part?.categoryId ?? positionCategory(analysed, answer.positionId),
    positionId: answer.positionId,
    positionName: answer.positionName,
    status: answer.status,
    reason: answer.reason,
    evidence: evidenceView(context, answer),
  };
}

const positionCategory = (analysed: Analysed, positionId: string | null) =>
  positionId ? (analysed.index.positions.get(positionId)?.categoryId ?? null) : null;

export function partView(analysed: Analysed, part: Part): PartView {
  return {
    id: part.id,
    partNumber: part.partNumber,
    name: part.name,
    component: part.component,
    categoryId: part.categoryId,
    categoryName:
      analysed.dataset.categories.find((c) => c.id === part.categoryId)?.name ?? part.categoryId,
    description: part.description,
    price: part.price,
    currency: part.currency,
    stock: part.stock,
    specs: { ...part.specs },
    tags: [...part.tags],
    drawing: part.drawing,
    replaces: part.replaces,
  };
}

export function timelineView(analysed: Analysed, timeline: Timeline): TimelineView {
  const recordIds = [...new Set([timeline.modelId, ...timeline.rows.map((r) => r.modelId)])];
  return {
    modelId: timeline.modelId,
    records: recordIds.map((id) => recordRef(analysed, id)),
    positionId: timeline.positionId,
    positionName: analysed.index.positions.get(timeline.positionId)?.name ?? timeline.positionId,
    span: { ...timeline.span },
    rows: timeline.rows.map((r) => ({
      id: r.id,
      modelId: r.modelId,
      partId: r.partId,
      partNumber: analysed.index.parts.get(r.partId)?.partNumber ?? null,
      from: r.serialFrom,
      to: r.serialTo,
    })),
    overlaps: timeline.overlaps.map((z) => ({ ...z })),
    gaps: timeline.gaps.map((z) => ({ ...z })),
    noPart: timeline.noPart.map((z) => ({ ...z })),
    interchangeable: timeline.interchangeable.map((z) => ({ ...z })),
  };
}

export function issueView(analysed: Analysed, issue: Issue): IssueView {
  const { index } = analysed;
  return {
    id: issue.id,
    kind: issue.kind,
    modelId: issue.modelId,
    machine: issue.modelId ? machineName(index, issue.modelId) : null,
    positionName: issue.positionId ? (index.positions.get(issue.positionId)?.name ?? null) : null,
    summary: issue.summary,
    impact: issue.impact,
  };
}

/** A machine and serial; a merged record names the kept model. */
function sampleRef(analysed: Analysed, modelId: string, serial: number): SampleRef {
  const model = findModel(analysed.dataset, modelId);
  const id = model?.id ?? modelId;
  return {
    ...recordRef(analysed, id),
    serial,
    serialText: model ? formatSerial(model, serial) : String(serial),
  };
}

/**
 * `fixOptions` builds new objects except `issue`, which is replaced by its view. The part numbers
 * in `labels.parts` are left out: `issue.parts` has them.
 */
export function issueDetail(
  analysed: Analysed,
  options: FixOptions,
  timeline: Timeline | null,
): IssueResponse {
  const { issue, labels, sample, ...rest } = options;
  const model = issue.modelId ? findModel(analysed.dataset, issue.modelId) : null;
  return {
    ...structuredClone(rest),
    issue: {
      ...issueView(analysed, issue),
      modelIds: [...issue.modelIds],
      span: issue.span ? { ...issue.span } : null,
      cause: issue.cause,
      parts: issue.partIds.map((id) => partRef(analysed, id)),
      chain: issue.chain.map((id) => partRef(analysed, id)),
    },
    model: model ? modelView(analysed, model) : null,
    labels: { machines: [...labels.machines], position: labels.position, serials: labels.serials },
    sample: sample ? sampleRef(analysed, sample.modelId, sample.serial) : null,
    timeline: timeline ? timelineView(analysed, timeline) : null,
  };
}

const answerCount = (n: number) => `${String(n)} ${n === 1 ? 'answer' : 'answers'}`;

/** Counts and the resolved ids only: the raw outcome lists every changed answer. */
export function outcomeView(analysed: Analysed, outcome: Outcome): OutcomeView {
  const samples = outcome.samples.map((s) => ({
    ...sampleRef(analysed, s.modelId, s.serial),
    changed: s.changed.length,
    appeared: s.appeared,
    disappeared: s.disappeared,
    before: s.before ? { ...s.before } : null,
    after: s.after ? { ...s.after } : null,
  }));
  const total = samples.reduce((sum, s) => sum + s.changed, 0);
  const first = samples[0];
  const message = first
    ? `${answerCount(first.changed)} changed for ${first.machine} at ${first.serialText}.` +
      (total === first.changed ? '' : ` ${answerCount(total)} changed in total.`)
    : 'No answers changed.';
  return {
    resolvedIssueIds: [...outcome.resolvedIssueIds],
    // A `distinct` can open hundreds of issues, so only their number is sent.
    createdIssueCount: outcome.createdIssueIds.length,
    changedAnswers: total,
    samples,
    message,
  };
}
