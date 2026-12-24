import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { XIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const Sheet = SheetPrimitive.Root;
export const SheetClose = SheetPrimitive.Close;

/** A dialog on the bottom edge, for phones. */
export function SheetContent({
  className,
  children,
  ...props
}: SheetPrimitive.Popup.Props & { className?: string }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Backdrop data-slot="sheet-overlay" className="overlay" />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          'pop fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] space-y-4 overflow-y-auto rounded-t-2xl border-t bg-popover p-4 text-sm text-popover-foreground shadow-float outline-none',
          className,
        )}
        {...props}
      >
        {children}
        <SheetClose
          data-slot="sheet-close"
          render={
            <Button variant="ghost" size="icon" className="absolute top-1.5 right-1.5 size-11!" />
          }
        >
          <XIcon aria-hidden="true" />
          <span className="sr-only">Close</span>
        </SheetClose>
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  );
}

export function SheetHeader(props: ComponentProps<'div'>) {
  return <div data-slot="sheet-header" {...props} />;
}

export function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('flex flex-col gap-2 pt-2', className)}
      {...props}
    />
  );
}

export function SheetTitle({ className, ...props }: ComponentProps<'h2'>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('text-heading', className)}
      {...props}
    />
  );
}

export function SheetDescription({ className, ...props }: ComponentProps<'p'>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-muted-foreground', className)}
      {...props}
    />
  );
}
