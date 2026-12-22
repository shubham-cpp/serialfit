import type { IssueResponse } from '@/api-client/types';
import { ReplacementChain } from '@/components/replacement-chain';
import { SerialTimeline } from '@/components/serial-timeline';
import { count } from '@/lib/format';

/** What the records say about a problem: the ranges of its position, its chain or its two records. */
export function Evidence({ detail }: { detail: IssueResponse }) {
  const { model, timeline, sample, labels } = detail;
  const machine = sample ? { model: sample.modelId, serial: sample.serial } : null;
  return (
    <div className="space-y-4">
      {detail.kind === 'broken-chain' ? (
        <>
          <ReplacementChain
            chain={detail.route}
            loopTo={detail.loopTo}
            partId={null}
            fittedId={detail.fittedId}
            cutAfter={detail.loopTo ? detail.link.from.id : null}
            positionId={null}
            broken
            machine={machine}
          />
          {labels.machines.length > 1 ? (
            <p className="text-sm">Used on {labels.machines.join(', ')}.</p>
          ) : null}
        </>
      ) : null}
      {detail.kind === 'duplicate-model' ? <Records detail={detail} /> : null}
      {timeline && model ? (
        <SerialTimeline
          timeline={timeline}
          model={model}
          serial={null}
          partId={null}
          machine={machine}
        />
      ) : null}
    </div>
  );
}

function Records({ detail }: { detail: Extract<IssueResponse, { kind: 'duplicate-model' }> }) {
  const { records, split } = detail;
  const head = (
    <tr className="border-b text-xs">
      <th scope="col" className="py-1.5 pr-3 text-left font-semibold">
        Position
      </th>
      {records.map(({ modelId, name }) => (
        <th key={modelId} scope="col" className="py-1.5 pl-3 text-right font-semibold">
          {name}
        </th>
      ))}
    </tr>
  );
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm tabular-nums">
        {records.map(({ modelId, name, rowCount }) => (
          <div key={modelId} className="contents">
            <dt className="font-medium">{name}</dt>
            <dd>{count(rowCount, 'serial range')}</dd>
          </div>
        ))}
      </dl>
      <details className="text-sm">
        <summary className="cursor-pointer rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-lg:py-2.5">
          {count(split.length, 'position differs', 'positions differ')}
        </summary>
        <table className="mt-2 w-full tabular-nums">
          <caption className="sr-only">Serial ranges on each record, by position</caption>
          <thead>{head}</thead>
          <tbody>
            {split.map(({ positionId, positionName, rowCounts }) => (
              <tr key={positionId} className="border-b last:border-b-0">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  {positionName}
                </th>
                {rowCounts.map((n, index) => (
                  <td key={records[index]?.modelId ?? index} className="py-1.5 pl-3 text-right">
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
