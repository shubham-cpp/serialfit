import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import type { FitItem } from '@/api-client/types';
import { cn } from '@/lib/utils';
import { FitResultRow } from './fit-result-row';
import type { ChangeSearch } from './filter-fields';
import type { FitSearch } from './search';
import { useGroupVirtualizer } from './use-group-virtualizer';

const COLUMNS = [
  { sort: 'position', label: 'Position', width: 'w-[19%]' },
  { sort: 'status', label: 'Status', width: 'w-28' },
  { sort: 'part', label: 'Part number', width: 'w-36' },
  { sort: 'name', label: 'Part name', width: 'w-[25%]' },
  { sort: null, label: 'Why', width: '' },
] as const;

type ResultsTableProps = {
  answers: readonly FitItem[];
  search: FitSearch;
  onChange: ChangeSearch;
  /** Off on a tablet: there the position is a second line under the part's name. */
  positionColumn: boolean;
  /** Names the table, e.g. "Answers for Brannvik Varde 25 at BFB-31000". */
  label: string;
};

export function ResultsTable({
  answers,
  search,
  onChange,
  positionColumn,
  label,
}: ResultsTableProps) {
  const columns = positionColumn ? COLUMNS : COLUMNS.slice(1);
  // Most rows take one line of 24px plus padding; the real height is measured once rendered.
  const { groups, startRef, items, measureElement, before, after } =
    useGroupVirtualizer<HTMLTableSectionElement>(
      answers,
      (group) => group.items.length * (positionColumn ? 41 : 57),
    );
  const sorted = search.sort ?? 'position';
  const descending = search.order === 'desc';

  return (
    // Clip, not hidden: a hidden overflow would make this the scroll box and unstick the header.
    <div className="overflow-clip surface">
      <table
        aria-label={label}
        aria-rowcount={answers.length + 1}
        className="w-full table-fixed text-sm"
      >
        <thead className="sticky top-0 z-10 bg-muted text-muted-foreground shadow-[0_1px_0_var(--border)]">
          <tr aria-rowindex={1}>
            {columns.map(({ sort, label: column, width }) => {
              const active = sort === sorted;
              const SortIcon = !active
                ? ChevronsUpDownIcon
                : descending
                  ? ArrowDownIcon
                  : ArrowUpIcon;
              return (
                <th
                  key={column}
                  scope="col"
                  {...(active ? { 'aria-sort': descending ? 'descending' : 'ascending' } : {})}
                  className={cn('px-1 py-1 text-left text-xs font-medium', width)}
                >
                  {sort === null ? (
                    <span className="px-2">{column}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onChange({
                          sort: sort === 'position' ? undefined : sort,
                          order: active && !descending ? 'desc' : undefined,
                        });
                      }}
                      className="inline-flex h-11 lg:h-7 items-center gap-1 rounded-md px-2 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {column}
                      <SortIcon
                        aria-hidden="true"
                        className={cn('size-3.5', active && 'text-foreground')}
                      />
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody ref={startRef} aria-hidden="true">
          <tr>
            <td colSpan={columns.length} style={{ height: before }} />
          </tr>
        </tbody>
        {items.map(({ index, key }) => {
          const group = groups[index];
          if (!group) return null;
          return (
            <tbody key={key} data-index={index} ref={measureElement}>
              {group.items.map((item, i) => (
                <FitResultRow
                  key={item.key}
                  item={item}
                  group={i === 0 ? group : null}
                  positionColumn={positionColumn}
                  rowIndex={group.offset + i + 2}
                />
              ))}
            </tbody>
          );
        })}
        <tbody aria-hidden="true">
          <tr>
            <td colSpan={columns.length} style={{ height: after }} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
