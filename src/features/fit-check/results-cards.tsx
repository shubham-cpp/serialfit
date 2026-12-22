import type { FitItem } from '@/api-client/types';
import { DeskLinks } from './desk-links';
import { FitResultCard } from './fit-result-card';
import { shortTitle } from './group';
import { useGroupVirtualizer } from './use-group-virtualizer';

type ResultsCardsProps = { answers: readonly FitItem[]; label: string };

/** The phone list: one card per position. A position with one answer is that answer. */
export function ResultsCards({ answers, label }: ResultsCardsProps) {
  const { groups, startRef, items, measureElement, before, after } =
    useGroupVirtualizer<HTMLUListElement>(
      answers,
      // Measured at 390px. The closer these are, the less the scroll bar jumps.
      (group) =>
        (group.items.length === 1 ? 76 : 44 + group.items.length * 65) + group.issueIds.length * 60,
    );
  return (
    // Safari drops the list role when list-style is none.
    // eslint-disable-next-line jsx-a11y/no-redundant-roles
    <ul
      ref={startRef}
      role="list"
      aria-label={label}
      style={{ paddingTop: before, paddingBottom: after }}
    >
      {items.map(({ index, key }) => {
        const group = groups[index];
        if (!group) return null;
        const [only] = group.items;
        return (
          <li
            key={key}
            data-index={index}
            ref={measureElement}
            aria-setsize={groups.length}
            aria-posinset={index + 1}
            className="pb-2"
          >
            <div className="surface">
              {group.items.length === 1 && only ? (
                <FitResultCard item={only} title={shortTitle(only)} titleAs="h3" />
              ) : (
                <>
                  <h3 className="border-b px-3 py-2.5 text-sm font-semibold">
                    {group.positionName}
                  </h3>
                  <div className="divide-y">
                    {group.items.map((item) => (
                      <FitResultCard
                        key={item.key}
                        item={item}
                        title={item.partName ?? 'No part recorded'}
                      />
                    ))}
                  </div>
                </>
              )}
              {group.issueIds.length > 0 ? (
                <div className="border-t px-3">
                  <DeskLinks group={group} />
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
