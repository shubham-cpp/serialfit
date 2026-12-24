import { MapPinIcon } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import type { TimelineView } from '@/api-client/types';
import { PartRefLink, type MachineRef } from '@/components/part-ref-link';
import { formatSerial, formatSpan, type SerialFormat, type Span } from '@/core/client';
import { cn } from '@/lib/utils';
import { contains, entriesOf, lanesOf, lettersOf, zonesOf, type ZoneKind } from './entries';

/** Each zone has its own pattern and words. The colours only repeat them. */
const ZONE: Readonly<Record<ZoneKind, { label: string; text: string; pattern: string }>> = {
  gap: {
    label: 'Gap',
    text: 'No part recorded',
    pattern: 'pattern-diagonal border-dashed border-status-unknown text-status-unknown',
  },
  overlap: {
    label: 'Conflict',
    text: 'Two parts listed for the same serials',
    pattern: 'pattern-cross border-status-no-fit text-status-no-fit',
  },
  'no-part': {
    label: 'No part',
    text: 'Confirmed: no part is fitted here',
    pattern: 'pattern-dots border-foreground/60 text-foreground/70',
  },
  interchangeable: {
    label: 'Either part',
    text: 'Confirmed: both parts fit',
    pattern: 'pattern-lines border-status-fits text-status-fits',
  },
};

/** "BFB-10000 to BFB-19999", which may wrap between the serials but not inside one. */
function SerialRange({ model, span }: { model: SerialFormat; span: Span }) {
  return (
    <>
      <span className="whitespace-nowrap">{formatSerial(model, span.from)}</span>
      {span.from === span.to ? null : (
        <>
          {' to '}
          <span className="whitespace-nowrap">{formatSerial(model, span.to)}</span>
        </>
      )}
    </>
  );
}

type SerialTimelineProps = {
  timeline: TimelineView;
  model: SerialFormat;
  /** The serial to mark, or null for none. */
  serial: number | null;
  /** The part to highlight, or null for none. */
  partId: string | null;
  /** Set when that part has no range of its own here: the part whose serials it takes over. */
  sourceId?: string | null;
  /** The machine its part links ask about, when the URL does not name one. */
  machine?: MachineRef | null;
};

/**
 * Every serial range recorded for one position. The drawing is hidden from assistive technology;
 * the table under it has the same content and is there for everyone.
 */
export function SerialTimeline({
  timeline,
  model,
  serial,
  partId,
  sourceId = null,
  machine = null,
}: SerialTimelineProps) {
  const captionId = useId();
  const { span } = timeline;
  const length = span.to - span.from + 1;
  const percent = (value: number) => ((value - span.from) / length) * 100;
  const place = ({ from, to }: Span): CSSProperties => ({
    left: `${percent(from)}%`,
    width: `${percent(to + 1) - percent(from)}%`,
  });
  const zones = zonesOf(timeline);
  const entries = entriesOf(timeline);
  const letters = lettersOf(timeline);
  const highlighted = sourceId ?? partId;
  const several = timeline.records.length > 1;
  const inZone = serial !== null && zones.some((zone) => contains(zone, serial));
  const marker = serial !== null && contains(span, serial) ? percent(serial + 0.5) : null;

  return (
    <div className="space-y-4">
      <div aria-hidden="true" className="space-y-1.5 text-xs tabular-nums select-none">
        {marker !== null && serial !== null ? (
          <div className="relative h-6">
            <span
              className={cn(
                'absolute top-0 rounded-sm bg-foreground px-1.5 py-0.5 font-semibold whitespace-nowrap text-background',
                // Near an edge the label grows inwards, so it never leaves the drawing.
                marker >= 20 && marker <= 80 && '-translate-x-1/2',
              )}
              style={marker > 80 ? { right: `${100 - marker}%` } : { left: `${marker}%` }}
            >
              Your serial {formatSerial(model, serial)}
            </span>
          </div>
        ) : null}
        <div className="space-y-2">
          {lanesOf(timeline).map(({ record, lanes }) => (
            <div key={record.modelId} className="space-y-1">
              {several ? <p className="font-medium">{record.machine}</p> : null}
              {lanes.map((lane, index) => (
                // oxlint-disable-next-line react/no-array-index-key -- a lane is only a place
                <div key={index}>
                  {/* The labels have a line of their own: no pattern or marker crosses them. */}
                  <div className="relative h-4 leading-4">
                    {lane.map((row) => (
                      <span
                        key={row.id}
                        className={cn(
                          '@container absolute whitespace-nowrap',
                          row.partId === highlighted && 'font-semibold',
                        )}
                        style={place(row)}
                      >
                        {letters.has(row.partId) ? (
                          <>
                            <span className="font-semibold">{letters.get(row.partId)}</span>
                            <span className="hidden @min-[7rem]:inline">
                              {' '}
                              {row.partNumber ?? row.partId}
                            </span>
                          </>
                        ) : (
                          (row.partNumber ?? row.partId)
                        )}
                      </span>
                    ))}
                    {lane.length === 0 ? (
                      <span className="text-muted-foreground">Nothing recorded</span>
                    ) : null}
                  </div>
                  <div className="relative h-5 rounded-sm bg-muted">
                    {lane.map((row) => (
                      <div key={row.id} className="absolute inset-y-0 px-px" style={place(row)}>
                        <div
                          className={cn(
                            'h-full rounded-sm',
                            row.partId === highlighted
                              ? 'border-2 border-brand bg-brand-soft'
                              : 'border border-input bg-card',
                          )}
                        />
                      </div>
                    ))}
                    {/* Zones cross every lane. An overlap stays see-through, so both bars show. */}
                    {zones.map((zone) => (
                      <div
                        key={`${zone.kind}-${zone.from}`}
                        className={cn(
                          'absolute inset-y-0 rounded-sm border',
                          ZONE[zone.kind].pattern,
                        )}
                        style={place(zone)}
                      />
                    ))}
                    {marker === null ? null : (
                      <div
                        className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 bg-foreground forced-colors:bg-[CanvasText]"
                        style={{ left: `${marker}%` }}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>{formatSerial(model, span.from)}</span>
          <span>{formatSerial(model, span.to)}</span>
        </div>
        {zones.length > 0 ? (
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {zones.map((zone) => (
              <li key={`${zone.kind}-${zone.from}`} className="flex items-center gap-1.5">
                <span
                  className={cn('h-4 w-6 shrink-0 rounded-sm border', ZONE[zone.kind].pattern)}
                />
                <span>
                  <span className="font-semibold">{ZONE[zone.kind].label}:</span>{' '}
                  {formatSpan(model, zone)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <table aria-describedby={captionId} className="w-full text-sm tabular-nums">
        <caption id={captionId} className="pb-1.5 text-left text-xs text-muted-foreground">
          {`Serial ranges for ${timeline.positionName}`}
          {serial === null ? '' : `, with ${formatSerial(model, serial)} marked`}
        </caption>
        <thead>
          <tr className="border-b text-left text-xs">
            <th scope="col" className="py-1.5 pr-3 pl-1 font-semibold">
              Serials
            </th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">
              Part
            </th>
            {several ? (
              <th scope="col" className="py-1.5 font-semibold">
                Machine record
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const here = serial !== null && entry.kind !== 'empty' && contains(entry, serial);
            return (
              <tr
                key={entry.key}
                className={cn(
                  'border-b align-top last:border-b-0',
                  // Inside a gap or a conflict, that is the line to read.
                  here && (!inZone || entry.kind !== 'part') && 'bg-brand-soft',
                )}
              >
                <th scope="row" className="py-1.5 pr-3 pl-1 text-left font-normal">
                  <SerialRange model={model} span={entry} />
                  {here ? (
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold">
                      <MapPinIcon aria-hidden="true" className="size-3.5" />
                      Your serial
                    </span>
                  ) : null}
                </th>
                <td className="py-1.5 pr-3">
                  {entry.kind === 'part' ? (
                    <>
                      {letters.has(entry.row.partId) ? (
                        <span className="mr-1 font-semibold">{letters.get(entry.row.partId)} </span>
                      ) : null}
                      {entry.row.partId === partId ? (
                        <span className="font-semibold">
                          <span className="whitespace-nowrap">{entry.row.partNumber}</span> (this
                          part)
                        </span>
                      ) : (
                        <PartRefLink
                          part={{ id: entry.row.partId, partNumber: entry.row.partNumber }}
                          positionId={timeline.positionId}
                          machine={machine}
                        />
                      )}
                      {entry.row.partId === sourceId ? (
                        <span className="font-semibold"> (used for this part)</span>
                      ) : null}
                    </>
                  ) : entry.kind === 'empty' ? (
                    'Nothing recorded'
                  ) : (
                    <>
                      <span className="font-semibold">{ZONE[entry.kind].label}.</span>{' '}
                      {ZONE[entry.kind].text}
                    </>
                  )}
                </td>
                {several ? (
                  <td className="py-1.5">
                    {entry.kind === 'part' || entry.kind === 'empty'
                      ? entry.record
                      : 'Both records'}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
