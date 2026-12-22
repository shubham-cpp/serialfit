import { Link } from '@tanstack/react-router';
import { linkClass } from '@/lib/styles';
import { cn } from '@/lib/utils';
import { DataText } from './data-text';

/** Back to the Fit check, with the machine, serial and filters that are in the URL. */
export function BackLink({ children }: { children: string }) {
  return (
    <Link
      to="/"
      search={(current) => ({ ...current, position: undefined })}
      className={cn(linkClass, 'inline-flex min-h-6 items-center text-sm max-lg:py-2.5')}
    >
      <span>
        <DataText>{children}</DataText>
      </span>
    </Link>
  );
}
