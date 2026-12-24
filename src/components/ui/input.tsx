import type { ComponentProps } from 'react';
import { fieldClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input className={cn(fieldClass, 'h-11 min-w-0 px-3 py-1 lg:h-10', className)} {...props} />
  );
}
