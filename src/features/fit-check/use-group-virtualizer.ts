import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PositionGroup } from './group';

/**
 * Virtualizes position groups against the page scroll, so there is no scroll area inside the page
 * and Back returns to the same place. The caller renders `items` between two spacers of `before`
 * and `after` pixels, which keeps the native table and list elements.
 */
export function useGroupVirtualizer<T extends HTMLElement>(
  groups: readonly PositionGroup[],
  estimate: (group: PositionGroup) => number,
) {
  // Goes on the element whose top edge is the start of the list.
  const startRef = useRef<T>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  // After every render: anything above the list (a field error, a wrapped filter) can move it.
  // The list's own position does not depend on the value set here, so this settles at once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const top = startRef.current?.getBoundingClientRect().top ?? 0;
    setScrollMargin(Math.round(top + window.scrollY));
  });

  const virtualizer = useWindowVirtualizer({
    count: groups.length,
    estimateSize: (index) => {
      const group = groups[index];
      return group ? estimate(group) : 0;
    },
    getItemKey: (index) => groups[index]?.key ?? index,
    overscan: 8,
    scrollMargin,
  });

  const items = virtualizer.getVirtualItems();
  return {
    startRef,
    items,
    measureElement: virtualizer.measureElement,
    before: (items[0]?.start ?? scrollMargin) - scrollMargin,
    after: virtualizer.getTotalSize() + scrollMargin - (items.at(-1)?.end ?? scrollMargin),
  };
}
