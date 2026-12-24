import { ChevronDownIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { fieldClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

/** `className` is for the box around it. Its options are plain `<option>` elements. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <div className={cn('relative w-full', className)}>
      <select
        className={cn(
          fieldClass,
          'h-11 min-w-0 appearance-none py-1 pr-8 pl-3 select-none lg:h-10 [&_:is(option,optgroup)]:bg-[Canvas] [&_:is(option,optgroup)]:text-[CanvasText]',
        )}
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  );
}
