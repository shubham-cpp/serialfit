import type { FitItem } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { StatusBadge } from '@/components/status-badge';
import { PartLink } from './part-link';
import { Why } from './why';

type FitResultCardProps = {
  item: FitItem;
  /** The first line: the part's name, or a heading when the card is a position's only answer. */
  title: string;
  titleAs?: 'p' | 'h3';
};

/** One answer in two lines. The whole block opens the part. */
export function FitResultCard({ item, title, titleAs: Title = 'p' }: FitResultCardProps) {
  return (
    <div className="relative space-y-1 px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <Title className="text-sm font-medium">
          <DataText>{title}</DataText>
        </Title>
        <StatusBadge status={item.status} />
      </div>
      <p className="text-xs text-muted-foreground">
        <PartLink item={item} stretched /> <Why item={item} />
      </p>
    </div>
  );
}
