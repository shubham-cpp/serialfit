import { Link } from '@tanstack/react-router';
import type { SampleRef } from '@/api-client/types';
import { linkClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

/** To the Fit check, at a machine and serial that a problem or a fix is about. */
export function FitCheckLink({ sample, children }: { sample: SampleRef; children: string }) {
  return (
    <Link
      to="/"
      search={{ model: sample.modelId, serial: sample.serial }}
      className={cn(linkClass, 'inline-flex min-h-6 items-center text-sm max-lg:py-2.5')}
    >
      {children}
    </Link>
  );
}
