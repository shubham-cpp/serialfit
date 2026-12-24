import type { Analysed } from '../analyse.ts';
import { walkChain } from '../fit/chain.ts';
import { formatSpan } from '../fit/serial.ts';
import { groupOf, machineName, rowsOfModel, rowsOfPart } from '../lookup.ts';
import type { FitmentRow, Issue } from '../types.ts';
import { applyFix, breakLimits, replacementProblem } from './apply.ts';
import { sampleSerial, type Sample } from './outcome.ts';

export type IssueLabels = Readonly<{
  /** Make and model, e.g. "Brannvik Varde 25" (both records for a duplicate). */
  machines: readonly string[];
  position: string | null;
  /** Part numbers of the parts in doubt. */
  parts: readonly string[];
  /** e.g. "BFB-30000 to BFB-31999". */
  serials: string | null;
}>;

export type ExtendOption = Readonly<{
  rowId: string;
  partId: string;
  partNumber: string;
  /** before: the range ends just before the gap and runs forward; after: it starts after it and runs back. */
  side: 'before' | 'after';
  from: number;
  to: number;
}>;

export type Candidate = Readonly<{
  partId: string;
  partNumber: string;
  name: string;
  /** claims: its description says it replaces this part; same-component: an unused part of the same kind. */
  why: 'claims' | 'same-component';
  /** Specs that are not those of the part it would replace. Empty: it is the same size. */
  differs: readonly Readonly<{ spec: string; is: string; was: string }>[];
}>;

/** A part in a replacement chain. A part that is not in the catalogue has no number. */
export type ChainPart = Readonly<{ id: string; partNumber: string | null }>;

export type FixOptions = Readonly<{
  issue: Issue;
  title: string;
  labels: IssueLabels;
  sample: Sample | null;
}> &
  Readonly<
    | {
        kind: 'overlap';
        /** null when one range sits inside the other (a break would drop serials). */
        setBreak: Readonly<{
          min: number;
          max: number;
          /** Part number of the range that ends at the break, and of the one that starts there. */
          earlier: string;
          later: string;
        }> | null;
      }
    | { kind: 'gap'; extend: ExtendOption[] }
    | {
        kind: 'broken-chain';
        candidates: Candidate[];
        /** The bad link, which `unlink` removes and `replace` points elsewhere. */
        link: Readonly<{ from: ChainPart; to: ChainPart; name: string }>;
        /** The part fitted on the machine, or null when the chain is on no machine. */
        fittedId: string | null;
        /** Every part from the fitted one on, up to the bad end or once round the loop. */
        route: readonly ChainPart[];
        /** The part the last link of a loop leads back to. */
        loopTo: ChainPart | null;
      }
    | {
        kind: 'duplicate-model';
        records: readonly Readonly<{ modelId: string; name: string; rowCount: number }>[];
        suggestedKeepId: string;
        /** How many problems `distinct` opens: positions recorded on one record only become gaps. */
        distinctOpens: number;
        /** Positions whose rows differ between the records, with each record's row count. */
        split: readonly Readonly<{
          positionId: string;
          positionName: string;
          rowCounts: readonly number[];
        }>[];
      }
  >;

const MAX_CANDIDATES = 5;

/** What the desk needs to show an issue and offer its fixes. null for an unknown issue id. */
export function fixOptions(analysed: Analysed, issueId: string): FixOptions | null {
  const issue = analysed.issuesById.get(issueId);
  if (!issue) return null;
  const { index, dataset: ds } = analysed;
  const model = issue.modelId ? index.models.get(issue.modelId) : undefined;
  const partNumber = (id: string) => index.parts.get(id)?.partNumber ?? id;
  const serials = model && issue.span ? formatSpan(model, issue.span) : null;
  const base = {
    issue,
    labels: {
      machines: issue.modelIds.map((id) => machineName(index, id)),
      position: issue.positionId ? (index.positions.get(issue.positionId)?.name ?? null) : null,
      parts: issue.partIds.map(partNumber),
      serials,
    },
    sample: sampleSerial(analysed, issue),
  };
  const rows = issue.fitmentIds
    .map((id) => index.rows.get(id))
    .filter((r): r is FitmentRow => r !== undefined);

  switch (issue.kind) {
    case 'overlap': {
      const [lo, hi] = rows;
      const limits = lo && hi && hi.serialTo >= lo.serialTo ? breakLimits(lo, hi) : null;
      return {
        ...base,
        kind: 'overlap',
        title: `Two parts claim ${serials ?? 'the same serials'}`,
        setBreak:
          limits && lo && hi
            ? { ...limits, earlier: partNumber(lo.partId), later: partNumber(hi.partId) }
            : null,
      };
    }
    case 'gap': {
      const span = issue.span ?? { from: 0, to: 0 };
      const extend = rows.map((r): ExtendOption => {
        const before = r.serialTo === span.from - 1;
        return {
          rowId: r.id,
          partId: r.partId,
          partNumber: partNumber(r.partId),
          side: before ? 'before' : 'after',
          from: before ? r.serialFrom : span.from,
          to: before ? span.to : r.serialTo,
        };
      });
      return {
        ...base,
        kind: 'gap',
        title: `No part for ${serials ?? 'these serials'}`,
        extend,
      };
    }
    case 'broken-chain': {
      const linkFrom = issue.id.slice('bc.'.length);
      const old = index.parts.get(linkFrom);
      const component = old?.component;
      const differs = (specs: Readonly<Record<string, string>>) =>
        Object.entries(specs).flatMap(([spec, is]) => {
          const was = old?.specs[spec];
          return was === undefined || was === is ? [] : [{ spec, is, was }];
        });
      const chainPart = (id: string): ChainPart => ({
        id,
        partNumber: index.parts.get(id)?.partNumber ?? null,
      });
      const group = issue.modelId ? groupOf(index, issue.modelId) : [];
      const fittedId =
        issue.partIds.find((id) =>
          rowsOfPart(index, id).some(
            (r) => group.includes(r.modelId) && r.positionId === issue.positionId,
          ),
        ) ?? null;
      const route = walkChain(
        index.links,
        (id) => index.parts.has(id),
        fittedId ?? issue.chain[0] ?? linkFrom,
      ).chain;
      const loopTo = issue.cause === 'loop' ? index.links.get(route.at(-1) ?? '') : undefined;
      const usable = ds.parts.filter(
        (p) => p.component === component && replacementProblem(analysed, issue, p.id) === null,
      );
      const candidates: Candidate[] =
        issue.cause === 'loop'
          ? []
          : [
              ...usable
                .filter((p) => p.replaces === linkFrom)
                .map((p) => ({ p, why: 'claims' as const })),
              // The same size first: only that can take its place without a second look.
              ...usable
                .filter((p) => p.replaces !== linkFrom)
                .toSorted((a, b) => differs(a.specs).length - differs(b.specs).length)
                .map((p) => ({ p, why: 'same-component' as const })),
            ]
              .slice(0, MAX_CANDIDATES)
              .map(({ p, why }) => ({
                partId: p.id,
                partNumber: p.partNumber,
                name: p.name,
                why,
                differs: differs(p.specs),
              }));
      return {
        ...base,
        kind: 'broken-chain',
        title:
          issue.cause === 'missing-target'
            ? 'Replacement missing from the catalogue'
            : issue.cause === 'loop'
              ? 'Replacement chain loops'
              : 'Replacement recorded for another position',
        candidates,
        link: {
          from: chainPart(linkFrom),
          to: chainPart(index.links.get(linkFrom) ?? ''),
          name: old?.name ?? '',
        },
        fittedId,
        route: route.map(chainPart),
        loopTo: loopTo === undefined ? null : chainPart(loopTo),
      };
    }
    case 'duplicate-model': {
      const records = issue.modelIds.map((id) => ({
        modelId: id,
        name: machineName(index, id),
        rowCount: rowsOfModel(index, id).length,
      }));
      const keep = records.reduce((best, r) => (r.rowCount > best.rowCount ? r : best));
      const signature = (modelId: string, positionId: string) =>
        rowsOfModel(index, modelId)
          .filter((r) => r.positionId === positionId)
          .map((r) => `${r.partId}:${r.serialFrom}-${r.serialTo}`)
          .toSorted()
          .join(',');
      const positionIds = [
        ...new Set(issue.modelIds.flatMap((id) => rowsOfModel(index, id).map((r) => r.positionId))),
      ].toSorted();
      const split = positionIds
        .filter((p) => new Set(issue.modelIds.map((id) => signature(id, p))).size > 1)
        .map((positionId) => ({
          positionId,
          positionName: index.positions.get(positionId)?.name ?? positionId,
          rowCounts: issue.modelIds.map(
            (id) => rowsOfModel(index, id).filter((r) => r.positionId === positionId).length,
          ),
        }));
      const apart = applyFix(analysed, { kind: 'distinct', issueId });
      return {
        ...base,
        kind: 'duplicate-model',
        title: 'Same machine entered twice',
        records,
        suggestedKeepId: keep.modelId,
        distinctOpens: apart.ok
          ? apart.analysed.issues.filter((i) => !analysed.issuesById.has(i.id)).length
          : 0,
        split,
      };
    }
  }
}
