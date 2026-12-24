import type { TimelineView } from '@/api-client/types';
import type { Span } from '@/core/client';

export type ZoneKind = 'gap' | 'overlap' | 'no-part' | 'interchangeable';

export type Zone = Span & Readonly<{ kind: ZoneKind }>;
export type PartRange = TimelineView['rows'][number];

/** One line of the table: a part's range, or a stretch of serials that needs explaining. */
export type TimelineEntry =
  | (Span & Readonly<{ key: string; kind: 'part'; row: PartRange; record: string | null }>)
  /** One record of a machine entered twice that has nothing for this position. */
  | (Span & Readonly<{ key: string; kind: 'empty'; record: string | null }>)
  | (Zone & Readonly<{ key: string }>);

export const contains = (span: Span, serial: number) => span.from <= serial && serial <= span.to;

/** Every stretch that is not simply "one part fits", in serial order. */
export function zonesOf(timeline: TimelineView): Zone[] {
  const zones = (kind: ZoneKind, spans: readonly Span[]) =>
    spans.map(({ from, to }) => ({ kind, from, to }));
  return [
    ...zones('gap', timeline.gaps),
    ...zones('overlap', timeline.overlaps),
    ...zones('no-part', timeline.noPart),
    ...zones('interchangeable', timeline.interchangeable),
  ].toSorted((a, b) => a.from - b.from);
}

/** The whole timeline as table lines, in serial order. The drawing shows nothing this leaves out. */
export function entriesOf(timeline: TimelineView): TimelineEntry[] {
  const several = timeline.records.length > 1;
  const recordName = (id: string) =>
    several ? (timeline.records.find((r) => r.modelId === id)?.machine ?? null) : null;
  return [
    ...timeline.rows.map((row) => ({
      key: row.id,
      kind: 'part' as const,
      from: row.from,
      to: row.to,
      row,
      record: recordName(row.modelId),
    })),
    ...timeline.records
      .filter(({ modelId }) => several && !timeline.rows.some((row) => row.modelId === modelId))
      .map(({ modelId, machine }) => ({
        ...timeline.span,
        key: `empty-${modelId}`,
        kind: 'empty' as const,
        record: machine,
      })),
    ...zonesOf(timeline).map((zone) => ({ ...zone, key: `${zone.kind}-${zone.from}-${zone.to}` })),
  ].toSorted((a, b) => a.from - b.from || a.to - b.to);
}

/**
 * Rows of the drawing: one group per machine record, and inside it as many lanes as it takes for
 * no two ranges of a lane to overlap. So parts that claim the same serials sit above each other.
 */
export function lanesOf(timeline: TimelineView) {
  return timeline.records.map((record) => {
    const lanes: PartRange[][] = [];
    const rows = timeline.rows.filter((row) => row.modelId === record.modelId);
    for (const row of rows.toSorted((a, b) => a.from - b.from)) {
      const lane = lanes.find((l) => (l.at(-1)?.to ?? -1) < row.from);
      if (lane) lane.push(row);
      else lanes.push([row]);
    }
    return { record, lanes: lanes.length > 0 ? lanes : [[]] };
  });
}

/**
 * A letter per part, in serial order. The drawing labels its bars with them, because a narrow bar
 * has no room for a part number, and the table repeats them. One part needs none.
 */
export function lettersOf(timeline: TimelineView): ReadonlyMap<string, string> {
  const ids = [
    ...new Set(timeline.rows.toSorted((a, b) => a.from - b.from).map((row) => row.partId)),
  ];
  return new Map(ids.length > 1 ? ids.map((id, i) => [id, String.fromCharCode(65 + i)]) : []);
}
