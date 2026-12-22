import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { deskWidthClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

/**
 * The frame of the desk page. It is in the main bundle, so its text shows while the desk itself
 * still loads. Wider than the other pages: the desk is a multi-pane work area.
 */
export function DeskPage({ children }: { children?: ReactNode }) {
  return (
    <section className={cn('mx-auto flex w-full flex-1 flex-col gap-4 px-4 py-4', deskWidthClass)}>
      <div>
        <h1 className="text-xl font-semibold">Fitment desk</h1>
        <p className="text-sm text-muted-foreground">
          Review the data problems that make answers Unknown, and fix them.
        </p>
      </div>
      {children}
    </section>
  );
}

/**
 * The desk page while its code loads. As high as the desk will be, so the footer does not jump. It
 * says that it loads in words too: grey blocks alone can look like an empty page.
 */
export function DeskLoading() {
  return (
    <DeskPage>
      <div className="min-h-dvh space-y-3 rounded-lg border bg-card p-4 lg:min-h-[calc(100dvh-8.5rem)]">
        <p role="status" className="text-sm text-muted-foreground">
          {LOADING_DESK}
        </p>
        <QueueSkeleton />
      </div>
    </DeskPage>
  );
}

export const LOADING_DESK = 'Loading the desk.';

/** The shape of the first problems of the queue. */
export function QueueSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <Skeleton key={n} className="h-16 w-full" />
      ))}
    </div>
  );
}
