import type { FitStatus } from '@/core/client';
import { STATUS_STYLE } from '@/lib/fit-status';
import { cn } from '@/lib/utils';

export function StatusBadge({ status, large = false }: { status: FitStatus; large?: boolean }) {
  const { label, Icon, badge } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-md border font-medium whitespace-nowrap',
        large ? 'px-2.5 py-1 text-base' : 'px-1.5 py-0.5 text-xs',
        badge,
      )}
    >
      <Icon aria-hidden="true" className={large ? 'size-5' : 'size-3.5'} />
      {label}
    </span>
  );
}
