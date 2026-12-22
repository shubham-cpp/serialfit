import { Skeleton } from '@/components/ui/skeleton';

/** The shape of the part page while its answer loads: title, answer, timeline and details. */
export function PartSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6">
      <p role="status" className="sr-only">
        Loading the part.
      </p>
      <div aria-hidden="true" className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-6 max-w-64 bg-border" />
          <Skeleton className="h-7 max-w-md bg-border" />
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-5">
            <div className="space-y-3 rounded-lg border bg-card p-4">
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-8" />
              <Skeleton className="h-12 w-72" />
              <Skeleton className="h-9 w-40" />
            </div>
            <div className="space-y-3 rounded-lg border bg-card p-4">
              <Skeleton className="h-6 w-64" />
              <Skeleton className="h-20" />
              <Skeleton className="h-36" />
            </div>
          </div>
          <div className="space-y-4 rounded-lg border bg-card p-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-36" />
          </div>
        </div>
      </div>
    </div>
  );
}
