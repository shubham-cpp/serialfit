import type { SampleView } from '@/api-client/types';
import { StatusBadge } from '@/components/status-badge';
import { STATUS_ORDER } from '@/core/client';
import { cn } from '@/lib/utils';

/** The answers of one machine and serial by status, before and after the staged fixes. */
export function OutcomeDiff({ sample }: { sample: SampleView }) {
  const { before, after, machine, serialText } = sample;
  if (!before || !after) {
    return <p className="text-sm">This machine record is gone after these fixes.</p>;
  }
  return (
    <table className="w-full max-w-sm text-sm tabular-nums">
      <caption className="pb-1.5 text-left text-sm">
        {machine} at <span className="whitespace-nowrap">{serialText}</span>
      </caption>
      <thead>
        <tr className="border-b text-xs">
          <th scope="col" className="py-1.5 text-left font-semibold">
            Answer
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-semibold">
            Now
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-semibold">
            After
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-semibold">
            Change
          </th>
        </tr>
      </thead>
      <tbody>
        {STATUS_ORDER.map((status) => {
          const change = after[status] - before[status];
          return (
            <tr key={status} className="border-b last:border-b-0">
              <th scope="row" className="py-1.5 text-left font-normal">
                <StatusBadge status={status} />
              </th>
              <td className="py-1.5 pl-3 text-right">{before[status]}</td>
              <td className={cn('py-1.5 pl-3 text-right', change !== 0 && 'font-semibold')}>
                {after[status]}
              </td>
              <td className={cn('py-1.5 pl-3 text-right', change !== 0 && 'font-semibold')}>
                {change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '0'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
