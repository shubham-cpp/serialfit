import {
  ArrowRightLeftIcon,
  CircleCheckIcon,
  CircleQuestionMarkIcon,
  CircleXIcon,
  type LucideIcon,
} from 'lucide-react';
import type { FitStatus } from '@/core/client';

type StatusStyle = Readonly<{ label: string; Icon: LucideIcon; text: string; badge: string }>;

/** How each status looks everywhere: always an icon and a word, the colour only repeats them. */
export const STATUS_STYLE: Readonly<Record<FitStatus, StatusStyle>> = {
  fits: {
    label: 'Fits',
    Icon: CircleCheckIcon,
    text: 'text-status-fits',
    badge: 'border-status-fits-border bg-status-fits-soft text-status-fits',
  },
  replaced: {
    label: 'Replaced',
    Icon: ArrowRightLeftIcon,
    text: 'text-status-replaced',
    badge: 'border-status-replaced-border bg-status-replaced-soft text-status-replaced',
  },
  'no-fit': {
    label: 'No fit',
    Icon: CircleXIcon,
    text: 'text-status-no-fit',
    badge: 'border-status-no-fit-border bg-status-no-fit-soft text-status-no-fit',
  },
  unknown: {
    label: 'Unknown',
    Icon: CircleQuestionMarkIcon,
    text: 'text-status-unknown',
    badge: 'border-status-unknown-border bg-status-unknown-soft text-status-unknown',
  },
};
