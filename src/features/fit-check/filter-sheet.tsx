import type { RefObject } from 'react';
import type { CategoryView } from '@/api-client/types';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { CategoryField, SortFields, type ChangeSearch } from './filter-fields';
import { isFiltered, NO_FILTERS, type FitSearch } from './search';

type FilterSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets the focus back on close: it sits outside this lazy chunk, so Radix cannot know it. */
  triggerRef: RefObject<HTMLButtonElement | null>;
  search: FitSearch;
  categories: readonly CategoryView[];
  shown: number;
  onChange: ChangeSearch;
};

/** Mobile filters. Choices apply at once; the main button closes the sheet and says how many match. */
export default function FilterSheet({
  open,
  onOpenChange,
  triggerRef,
  search,
  categories,
  shown,
  onChange,
}: FilterSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] gap-0 overflow-y-auto"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>Filter and sort</SheetTitle>
          <SheetDescription>The list changes as you choose.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <CategoryField categories={categories} value={search.category} onChange={onChange} />
          <SortFields search={search} onChange={onChange} />
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button size="lg" className="tabular-nums">
              Show {shown} {shown === 1 ? 'answer' : 'answers'}
            </Button>
          </SheetClose>
          {isFiltered(search) ? (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                onChange(NO_FILTERS);
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
