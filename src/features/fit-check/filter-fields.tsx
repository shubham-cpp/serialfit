import { useId } from 'react';
import type { CategoryView } from '@/api-client/types';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { FitSearch } from './search';

/** A change of the URL's search params: the new values, or a function of the current ones. */
export type ChangeSearch = (
  patch: Partial<FitSearch> | ((current: FitSearch) => Partial<FitSearch>),
  /** `replace` keeps the change out of the history. */
  options?: { replace: boolean },
) => void;

type CategoryFieldProps = {
  categories: readonly CategoryView[];
  value: string | undefined;
  onChange: ChangeSearch;
};

/** The category facet. Each count is what the category would show with the other filters kept. */
export function CategoryField({ categories, value, onChange }: CategoryFieldProps) {
  const id = useId();
  const total = categories.reduce((sum, category) => sum + category.total, 0);
  return (
    <div className="flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
      <label htmlFor={id} className="text-sm font-medium">
        Category
      </label>
      <NativeSelect
        id={id}
        className="w-full tabular-nums lg:w-60"
        value={value ?? ''}
        onChange={(event) => {
          onChange({ category: event.target.value || undefined });
        }}
      >
        <NativeSelectOption value="">All categories ({total})</NativeSelectOption>
        {/* From a link or another machine. Without an option the select would show "All". */}
        {value !== undefined && !categories.some((category) => category.id === value) ? (
          <NativeSelectOption value={value}>Not on this machine (0)</NativeSelectOption>
        ) : null}
        {categories.map((category) => (
          <NativeSelectOption key={category.id} value={category.id}>
            {category.name} ({category.total})
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

const SORTS = [
  { value: 'position', label: 'Position' },
  { value: 'part', label: 'Part number' },
  { value: 'name', label: 'Part name' },
  { value: 'status', label: 'Status' },
] as const;

/** Sorting for the card list, which has no column headers to press. */
export function SortFields({ search, onChange }: { search: FitSearch; onChange: ChangeSearch }) {
  const id = useId();
  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-sort`} className="text-sm font-medium">
          Sort by
        </label>
        <NativeSelect
          id={`${id}-sort`}
          className="w-full"
          value={search.sort ?? 'position'}
          onChange={(event) => {
            const sort = SORTS.find((s) => s.value === event.target.value)?.value;
            onChange({ sort: sort === 'position' ? undefined : sort });
          }}
        >
          {SORTS.map(({ value, label }) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-order`} className="text-sm font-medium">
          Order
        </label>
        <NativeSelect
          id={`${id}-order`}
          className="w-full"
          value={search.order ?? 'asc'}
          onChange={(event) => {
            onChange({ order: event.target.value === 'desc' ? 'desc' : undefined });
          }}
        >
          <NativeSelectOption value="asc">A to Z</NativeSelectOption>
          <NativeSelectOption value="desc">Z to A</NativeSelectOption>
        </NativeSelect>
      </div>
    </>
  );
}
