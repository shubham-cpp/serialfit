import type { FitItem } from '@/api-client/types';
import { PartRefLink } from '@/components/part-ref-link';

/** To the part page, for this answer's position. `stretched` makes the whole card the target. */
export function PartLink({ item, stretched = false }: { item: FitItem; stretched?: boolean }) {
  if (item.partId === null) return <span className="text-muted-foreground">No part recorded</span>;
  return (
    <PartRefLink
      part={{ id: item.partId, partNumber: item.partNumber }}
      positionId={item.positionId}
      className={stretched ? 'after:absolute after:inset-0' : 'inline-flex min-h-6 items-center'}
    />
  );
}
