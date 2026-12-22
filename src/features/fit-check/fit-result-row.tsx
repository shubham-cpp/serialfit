import type { FitItem } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { StatusBadge } from '@/components/status-badge';
import { DeskLinks } from './desk-links';
import type { PositionGroup } from './group';
import { PartLink } from './part-link';
import { Why } from './why';

type FitResultRowProps = {
  item: FitItem;
  /** Set on the first row of a position. */
  group: PositionGroup | null;
  /** A column for the position, whose cell spans the group. Without it the position is in the name. */
  positionColumn: boolean;
  /** 1-based place in the full table, header row included: most rows are not in the DOM. */
  rowIndex: number;
};

export function FitResultRow({ item, group, positionColumn, rowIndex }: FitResultRowProps) {
  return (
    <tr aria-rowindex={rowIndex} className="border-t align-top">
      {positionColumn && group ? (
        <th
          scope="rowgroup"
          rowSpan={group.items.length}
          className="px-3 py-2 text-left text-sm font-medium"
        >
          {group.positionName}
          <DeskLinks group={group} />
        </th>
      ) : null}
      <td className="px-3 py-2">
        <StatusBadge status={item.status} />
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        <PartLink item={item} />
      </td>
      <td className="px-3 py-2">
        {item.partName === null ? null : <DataText>{item.partName}</DataText>}
        {positionColumn ? null : (
          <div className="text-xs text-muted-foreground">
            {item.positionName}
            {group ? <DeskLinks group={group} /> : null}
          </div>
        )}
      </td>
      <td className="px-3 py-2 text-muted-foreground">
        <Why item={item} />
      </td>
    </tr>
  );
}
