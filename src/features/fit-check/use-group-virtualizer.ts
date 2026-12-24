import { useWindowVirtualizer, type VirtualItem } from '@tanstack/react-virtual';
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { FitItem } from '@/api-client/types';
import { groupByPosition, type PositionGroup } from './group';

/**
 * The heights measured the last time these answers were on screen. Back sets the old scroll at
 * once, and with estimates that place holds other rows: how far off depends on the reader's font.
 * Query returns the same array while its cache has the answers, so the heights live as long.
 */
const measured = new WeakMap<
  readonly FitItem[],
  Readonly<{ width: number; heights: VirtualItem[] }>
>();

/**
 * Virtualizes position groups against the page scroll, so there is no scroll area inside the page
 * and Back returns to the same place. The caller renders `items` between two spacers of `before`
 * and `after` pixels, which keeps the native table and list elements.
 */
export function useGroupVirtualizer<T extends HTMLElement>(
  answers: readonly FitItem[],
  estimate: (group: PositionGroup) => number,
) {
  const groups = groupByPosition(answers);
  // Goes on the element whose top edge is the start of the list.
  const startRef = useRef<T>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  // After every render: anything above the list (a field error, a wrapped filter) can move it.
  // The list's own position does not depend on the value set here, so this settles at once.
  // oxlint-disable-next-line react/exhaustive-deps -- runs after every render on purpose
  useLayoutEffect(() => {
    const top = startRef.current?.getBoundingClientRect().top ?? 0;
    setScrollMargin(Math.round(top + window.scrollY));
  });

  const [heights] = useState(() => {
    const last = measured.get(answers);
    // At another width the text wraps in other places.
    return last?.width === window.innerWidth ? last.heights : [];
  });
  // oxlint-disable-next-line react/incompatible-library -- the compiler is off, and it would skip this hook
  const virtualizer = useWindowVirtualizer({
    count: groups.length,
    estimateSize: (index) => {
      const group = groups[index];
      return group ? estimate(group) : 0;
    },
    getItemKey: (index) => groups[index]?.key ?? index,
    overscan: 8,
    scrollMargin,
    initialMeasurementsCache: heights,
  });

  const keepHeights = useEffectEvent(() => {
    measured.set(answers, { width: window.innerWidth, heights: virtualizer.takeSnapshot() });
  });
  useLayoutEffect(
    () => () => {
      keepHeights();
    },
    [],
  );

  const items = virtualizer.getVirtualItems();
  return {
    groups,
    startRef,
    items,
    measureElement: virtualizer.measureElement,
    before: (items[0]?.start ?? scrollMargin) - scrollMargin,
    after: virtualizer.getTotalSize() + scrollMargin - (items.at(-1)?.end ?? scrollMargin),
  };
}
