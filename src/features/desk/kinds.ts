import { ChevronsLeftRightEllipsisIcon, CopyIcon, LayersIcon, UnlinkIcon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { IssueKind } from '@/core/client';

/** How each kind of problem is named: the kind filter, the queue and the detail pane agree. */
export const KIND: Readonly<
  Record<IssueKind, Readonly<{ label: string; plural: string; Icon: LucideIcon }>>
> = {
  'duplicate-model': { label: 'Duplicate machine', plural: 'Duplicates', Icon: CopyIcon },
  'broken-chain': { label: 'Broken replacement', plural: 'Broken replacements', Icon: UnlinkIcon },
  overlap: { label: 'Conflict', plural: 'Conflicts', Icon: LayersIcon },
  gap: { label: 'Gap', plural: 'Gaps', Icon: ChevronsLeftRightEllipsisIcon },
};

export const KIND_ORDER: readonly IssueKind[] = [
  'duplicate-model',
  'broken-chain',
  'overlap',
  'gap',
];
