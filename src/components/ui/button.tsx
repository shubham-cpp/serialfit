import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** The look of a button, also for a link that should have it. */
export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center border bg-clip-padding font-medium whitespace-nowrap transition-[background-color,border-color,color,scale] duration-150 select-none active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground hover:bg-primary-hover',
        outline: 'border-border bg-card shadow-control hover:bg-accent aria-expanded:bg-accent',
        ghost:
          'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground',
        link: 'border-transparent text-brand underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 gap-1.5 rounded-lg px-3 text-sm lg:h-8',
        lg: 'h-11 gap-1.5 rounded-lg px-4 text-sm lg:h-10',
        icon: 'size-8 rounded-lg',
        text: 'text-xs',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

/** A plain `<button>`: Base UI's Button would add 3.3 kB to the first load, for nothing we use. */
export function Button({
  variant,
  size,
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      // oxlint-disable-next-line react/button-has-type -- the type is a prop, with a safe default
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
