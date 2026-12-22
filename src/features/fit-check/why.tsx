import type { FitItem } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { PartRefLink } from '@/components/part-ref-link';

/** The reason behind an answer. The part to order instead of a replaced one is a link. */
export function Why({ item }: { item: FitItem }) {
  const { why, replacement } = item.evidence;
  return (
    <DataText
      link={
        replacement && {
          partNumber: replacement.partNumber,
          // Above the link that covers a whole card (see PartLink).
          element: (
            <PartRefLink part={replacement} positionId={item.positionId} className="relative z-1" />
          ),
        }
      }
    >
      {why}
    </DataText>
  );
}
