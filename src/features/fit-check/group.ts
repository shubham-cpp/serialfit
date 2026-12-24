import type { FitItem } from '@/api-client/types';

export type PositionGroup = Readonly<{
  key: string;
  positionName: string;
  items: readonly FitItem[];
  /**
   * The problems behind the Unknown answers, once each. Not a machine entered twice: that one
   * problem touches many positions, so it has a single notice above the list.
   */
  issueIds: readonly string[];
  /** Answers before this group: the list is virtualized, so rows state their real place. */
  offset: number;
}>;

/**
 * Neighbouring answers for one position, as one group. The list keeps the server's order: sorted
 * by position every position is one group; sorted by part a position can appear more than once.
 */
export function groupByPosition(items: readonly FitItem[]): PositionGroup[] {
  const groups: (PositionGroup & { items: FitItem[]; issueIds: string[] })[] = [];
  let last: string | null | undefined;
  items.forEach((item, offset) => {
    let current = groups.at(-1);
    if (current && last === item.positionId) current.items.push(item);
    else {
      current = {
        key: item.key,
        positionName: item.positionName ?? 'Position not recorded',
        items: [item],
        issueIds: [],
        offset,
      };
      groups.push(current);
    }
    const { issueId } = item.evidence;
    if (
      item.status === 'unknown' &&
      item.reason !== 'duplicate-model' &&
      issueId !== null &&
      !current.issueIds.includes(issueId)
    ) {
      current.issueIds.push(issueId);
    }
    last = item.positionId;
  });
  return groups;
}

/**
 * A position's only answer in one line: the part's name when it says the position already
 * ("Engine oil filter 10 micron"), else the position with the part's size ("Side shift hose,
 * DN16 x 2800 mm").
 */
export function shortTitle({ partName, positionName }: FitItem): string {
  if (positionName === null) return partName ?? 'Position not recorded';
  if (partName === null) return positionName;
  if (partName.startsWith(positionName)) return partName;
  const size = /\S*\d.*$/.exec(partName)?.[0];
  return size === undefined ? positionName : `${positionName}, ${size}`;
}
