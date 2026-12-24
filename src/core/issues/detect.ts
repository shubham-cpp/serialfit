import { walkChain } from '../fit/chain.ts';
import { formatSpan } from '../fit/serial.ts';
import {
  byText,
  groupOf,
  machineKey,
  machineName,
  push,
  rangeOf,
  rowsOfModel,
  rowsOfPart,
  type Index,
} from '../lookup.ts';
import type { ChainCause, Dataset, FitmentRow, Issue, Span } from '../types.ts';
import { chainId, duplicateId, gapId, overlapId } from './ids.ts';

const sortedUnique = (ids: Iterable<string>) => [...new Set(ids)].toSorted(byText);

/** True when `spans` together cover every serial of `span`. */
function coveredBy(span: Span, spans: Span[]): boolean {
  let next = span.from;
  for (const s of spans.toSorted((a, b) => a.from - b.from)) {
    if (s.from > next) break;
    next = Math.max(next, s.to + 1);
    if (next > span.to) return true;
  }
  return next > span.to;
}

/**
 * Answers (`positionId|partId`) the `viewer` record gives as Unknown somewhere, because only `other`
 * says the part fits there.
 */
function unknownFromTwin(index: Index, viewer: string, other: string): string[] {
  const keyOf = (r: FitmentRow) => `${r.positionId}|${r.partId}`;
  const own = new Map<string, Span[]>();
  for (const r of rowsOfModel(index, viewer)) push(own, keyOf(r), rangeOf(r));
  const found = new Set<string>();
  for (const r of rowsOfModel(index, other)) {
    if (!coveredBy(rangeOf(r), own.get(keyOf(r)) ?? [])) found.add(keyOf(r));
  }
  return [...found];
}

/**
 * Finds every data problem from the data alone. Sorted by impact (descending), then machine,
 * then id, so the order is stable and the biggest problems come first.
 */
export function detectIssues(ds: Dataset, index: Index): Issue[] {
  const partNumber = (partId: string) => index.parts.get(partId)?.partNumber ?? partId;
  const positionName = (positionId: string) => index.positions.get(positionId)?.name ?? positionId;
  const keyOf = (modelId: string) => index.keys.get(modelId) ?? modelId;
  const none = { cause: null, missingPartId: null, chain: [] };
  const issues: Issue[] = [];

  for (const model of ds.models) {
    const group = groupOf(index, model.id);
    if (group[0] !== model.id) continue;
    const name = machineName(index, model.id);

    // Duplicate models: each record answers Unknown for parts only the other record covers.
    for (const twin of group.slice(1)) {
      const fromModel = unknownFromTwin(index, model.id, twin);
      const fromTwin = unknownFromTwin(index, twin, model.id);
      issues.push({
        ...none,
        id: duplicateId(keyOf(model.id), keyOf(twin)),
        kind: 'duplicate-model',
        modelId: model.id,
        modelIds: [model.id, twin],
        positionId: null,
        span: null,
        partIds: sortedUnique([...fromModel, ...fromTwin].map((key) => key.split('|')[1] ?? '')),
        fitmentIds: [],
        summary: `${name} and ${machineName(index, twin)} look like the same machine. Their fitment is split between the two records.`,
        impact: fromModel.length + fromTwin.length,
      });
    }

    // Overlaps (every position with rows) and gaps (required positions), per machine.
    const key = machineKey(index, model.id);
    const slots = new Map<string, FitmentRow[]>();
    for (const id of group) {
      for (const row of rowsOfModel(index, id)) push(slots, row.positionId, row);
    }
    const base = { ...none, modelId: model.id, modelIds: [...group] };
    const required = new Set(model.positionIds);
    const where = (positionId: string) => `${name}, ${positionName(positionId)}`;

    for (const positionId of sortedUnique([...model.positionIds, ...slots.keys()])) {
      const rows = (slots.get(positionId) ?? []).toSorted(
        (a, b) => a.serialFrom - b.serialFrom || byText(a.id, b.id),
      );
      rows.forEach((a, i) => {
        for (const b of rows.slice(i + 1)) {
          if (a.partId === b.partId || b.serialFrom > a.serialTo) continue;
          const span = { from: b.serialFrom, to: Math.min(a.serialTo, b.serialTo) };
          const pair = sortedUnique([a.partId, b.partId]);
          const confirmed = ds.interchangeable.some(
            (x) =>
              group.includes(x.modelId) &&
              x.positionId === positionId &&
              x.partIds[0] === pair[0] &&
              x.partIds[1] === pair[1] &&
              x.serialFrom <= span.from &&
              x.serialTo >= span.to,
          );
          if (confirmed) continue;
          issues.push({
            ...base,
            id: overlapId(key, positionId, a.id, b.id),
            kind: 'overlap',
            positionId,
            span,
            partIds: pair,
            fitmentIds: [a.id, b.id],
            summary: `${where(positionId)}: ${partNumber(a.partId)} and ${partNumber(b.partId)} both claim serials ${formatSpan(model, span)}.`,
            impact: 2,
          });
        }
      });

      if (!required.has(positionId)) continue;
      const covered: Span[] = [
        ...rows.map(rangeOf),
        ...ds.noPart
          .filter((n) => group.includes(n.modelId) && n.positionId === positionId)
          .map(rangeOf),
      ].toSorted((a, b) => a.from - b.from);
      const gaps: Span[] = [];
      let next = model.serialFrom;
      for (const span of covered) {
        if (span.from > next && next <= model.serialTo) {
          gaps.push({ from: next, to: Math.min(span.from - 1, model.serialTo) });
        }
        next = Math.max(next, span.to + 1);
      }
      if (next <= model.serialTo) gaps.push({ from: next, to: model.serialTo });
      for (const span of gaps) {
        // Only the parts on either side of the gap are in doubt; an empty position counts once.
        const edges = rows.filter(
          (r) => r.serialTo === span.from - 1 || r.serialFrom === span.to + 1,
        );
        const partIds = sortedUnique(edges.map((r) => r.partId));
        issues.push({
          ...base,
          id: gapId(key, positionId, span.from, span.to),
          kind: 'gap',
          positionId,
          span,
          partIds,
          fitmentIds: edges.map((r) => r.id),
          summary: `${where(positionId)}: no part recorded for serials ${formatSpan(model, span)}.`,
          impact: Math.max(1, partIds.length),
        });
      }
    }
  }

  issues.push(...chainIssues(index, partNumber));
  return issues.toSorted(
    (a, b) =>
      b.impact - a.impact ||
      (a.modelId === null ? 1 : 0) - (b.modelId === null ? 1 : 0) ||
      byText(a.modelId ?? '', b.modelId ?? '') ||
      byText(a.id, b.id),
  );
}

type Broken = {
  cause: ChainCause;
  /** Parts that run into the bad link. */
  affected: Set<string>;
  /** The answers that are Unknown, as `modelId|partId|positionId` (the machine's first record). */
  unknown: Set<string>;
  chain: string[];
};

/**
 * Broken replacement chains, one issue per bad link: a link to a missing part, a loop, or a final
 * part recorded for a different position than the part it replaces on the same machine.
 */
function chainIssues(index: Index, partNumber: (id: string) => string): Issue[] {
  const exists = (id: string) => index.parts.has(id);
  const machinesOf = (partId: string) =>
    sortedUnique(rowsOfPart(index, partId).map((r) => groupOf(index, r.modelId)[0] ?? ''));
  /** Every place the part has on a machine is one answer. */
  const addUnknown = (to: Set<string>, modelId: string, partId: string) => {
    for (const r of rowsOfPart(index, partId)) {
      if (groupOf(index, r.modelId)[0] === modelId) to.add(`${modelId}|${partId}|${r.positionId}`);
    }
  };
  const broken = new Map<string, Broken>();
  const entry = (linkFrom: string, cause: ChainCause, chain: string[]) => {
    const found = broken.get(linkFrom) ?? { cause, affected: new Set(), unknown: new Set(), chain };
    if (chain.length > found.chain.length) found.chain = chain;
    broken.set(linkFrom, found);
    return found;
  };

  for (const partId of index.links.keys()) {
    const walk = walkChain(index.links, exists, partId);
    if (walk.brokenAt !== null && walk.cause !== null) {
      const chain = walk.cause === 'loop' ? loopOf(index.links, walk.brokenAt) : walk.chain;
      const found = entry(walk.brokenAt, walk.cause, chain.filter(exists));
      found.affected.add(partId);
      for (const modelId of machinesOf(partId)) addUnknown(found.unknown, modelId, partId);
      continue;
    }
    // A valid chain: the final part must fit where the replaced part sits.
    const final = walk.chain.at(-1) ?? partId;
    for (const modelId of machinesOf(partId)) {
      if (!finalFits(index, modelId, partId, final)) {
        const found = entry(walk.chain.at(-2) ?? partId, 'final-does-not-fit', walk.chain);
        found.affected.add(partId);
        addUnknown(found.unknown, modelId, partId);
      }
    }
  }

  return [...broken].map(([linkFrom, { cause, affected, unknown, chain }]): Issue => {
    const target = index.links.get(linkFrom) ?? '';
    // SAFETY: addUnknown joins exactly three ids.
    const places = [...unknown]
      .map((p) => p.split('|') as [string, string, string])
      .toSorted((a, b) => byText(a[0], b[0]) || byText(a[1], b[1]));
    const modelIds = sortedUnique(places.map(([m]) => m));
    const [first] = places;
    const firstRow = first
      ? rowsOfPart(index, first[1])
          .filter((r) => groupOf(index, first[0]).includes(r.modelId))
          .toSorted((a, b) => a.serialFrom - b.serialFrom)[0]
      : undefined;
    const summary =
      cause === 'missing-target'
        ? `${partNumber(linkFrom)} points to a replacement that is not in the catalogue.`
        : cause === 'loop'
          ? `The replacement chain loops: ${[...chain, chain[0] ?? ''].map(partNumber).join(', then ')}.`
          : `${partNumber(linkFrom)} is replaced by ${partNumber(target)}, which is recorded for a different position on ${machineName(index, first?.[0] ?? '')}.`;
    return {
      id: chainId(linkFrom),
      kind: 'broken-chain',
      modelId: modelIds[0] ?? null,
      modelIds,
      positionId: firstRow?.positionId ?? null,
      span: firstRow ? rangeOf(firstRow) : null,
      partIds: sortedUnique(affected),
      fitmentIds: [],
      cause,
      missingPartId: cause === 'missing-target' ? target : null,
      chain,
      summary,
      impact: places.length,
    };
  });
}

/** The loop that `linkFrom` closes, starting at the part it points to. */
function loopOf(links: ReadonlyMap<string, string>, linkFrom: string): string[] {
  const start = links.get(linkFrom) ?? linkFrom;
  const loop = [start];
  for (let id = links.get(start); id !== undefined && id !== start; id = links.get(id)) {
    loop.push(id);
  }
  return loop;
}

/**
 * A replacement with no fitment of its own on the machine fits wherever the part it replaces fits.
 * One that has its own rows there must have them on the same position.
 */
function finalFits(index: Index, modelId: string, partId: string, final: string): boolean {
  const group = groupOf(index, modelId);
  const on = (id: string) =>
    rowsOfPart(index, id)
      .filter((r) => group.includes(r.modelId))
      .map((r) => r.positionId);
  const finalPositions = on(final);
  if (finalPositions.length === 0) return true;
  return on(partId).some((p) => finalPositions.includes(p));
}
