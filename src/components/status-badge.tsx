import type { FitStatus } from '@/core/client';
import { STATUS_STYLE } from '@/lib/fit-status';
import { cn } from '@/lib/utils';

export function StatusBadge({ status, large = false }: { status: FitStatus; large?: boolean }) {
  const { label, Icon, badge } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-full border font-medium whitespace-nowrap',
        large ? 'py-1 pr-3 pl-2 text-base' : 'py-0.5 pr-2 pl-1.5 text-xs',
        badge,
      )}
    >
      <Icon aria-hidden="true" className={large ? 'size-5' : 'size-3.5'} />
      {label}
    </span>
  );
}
