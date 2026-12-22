import { DeskLink } from '@/components/desk-link';
import type { PositionGroup } from './group';

/** The problems behind a position's Unknown answers, each linked once however many it causes. */
export function DeskLinks({ group }: { group: PositionGroup }) {
  return group.issueIds.map((issueId) => (
    <div key={issueId}>
      <DeskLink issueId={issueId} about={group.positionName} />
    </div>
  ));
}
