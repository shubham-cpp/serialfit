import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  Icon: LucideIcon;
  title: string;
  /** h1 when this is the whole page. */
  titleAs?: 'h1' | 'h2';
  children: ReactNode;
  action?: ReactNode;
};

/** A calm message in place of content: nothing chosen yet, nothing found, or something failed. */
export function EmptyState({
  Icon,
  title,
  titleAs: Title = 'h2',
  children,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border bg-card p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <Title className="text-base font-semibold">{title}</Title>
      </div>
      <div className="max-w-prose text-sm text-muted-foreground">{children}</div>
      {action}
    </div>
  );
}
