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
import { count } from '@/lib/format';
import { CategoryField, SortFields, type ChangeSearch } from './filter-fields';
import { isFiltered, NO_FILTERS, type FitSearch } from './search';

type FilterSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets the focus back on close. Safari does not focus a pressed button, so Base UI cannot know it. */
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
      <SheetContent finalFocus={triggerRef}>
        <SheetHeader>
          <SheetTitle>Filter and sort</SheetTitle>
          <SheetDescription>The list changes as you choose.</SheetDescription>
        </SheetHeader>
        <CategoryField categories={categories} value={search.category} onChange={onChange} />
        <SortFields search={search} onChange={onChange} />
        <SheetFooter>
          <SheetClose render={<Button size="lg" className="tabular-nums" />}>
            Show {count(shown, 'answer')}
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
