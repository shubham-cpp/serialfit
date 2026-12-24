import { Skeleton } from '@/components/ui/skeleton';

/** The shape of the results while the first answers load. The live region says it in words. */
export function ResultsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {['a', 'b', 'c', 'd'].map((key) => (
          <Skeleton key={key} className="h-11 bg-border! lg:h-[2.375rem]" />
        ))}
      </div>
      <Skeleton className="h-11 bg-border! lg:h-9" />
      <div className="space-y-px overflow-hidden rounded-lg border">
        {Array.from({ length: 10 }, (_, i) => (
          <Skeleton key={i} className="h-[4.5rem] rounded-none! bg-card! md:h-14 lg:h-10" />
        ))}
      </div>
    </div>
  );
}
