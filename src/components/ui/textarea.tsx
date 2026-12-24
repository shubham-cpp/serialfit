import type { ComponentProps } from 'react';
import { fieldClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(fieldClass, 'flex field-sizing-content min-h-16 px-3 py-2', className)}
      {...props}
    />
  );
}
