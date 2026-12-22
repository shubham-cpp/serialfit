import { Link } from '@tanstack/react-router';
import { linkClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

/** The page for an address that does not exist. A part has its own, in its route. */
export function NotFound() {
  return (
    <section className="mx-auto w-full max-w-6xl space-y-3 px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-title">Page not found</h1>
      <p className="text-sm text-muted-foreground">There is no page at this address.</p>
      <Link to="/" className={cn(linkClass, 'text-sm')}>
        Go to the fit check
      </Link>
    </section>
  );
}
