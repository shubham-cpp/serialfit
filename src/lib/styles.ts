/** A text link in content. Always underlined, so it does not rely on colour. */
export const linkClass =
  'rounded-sm font-medium text-brand underline decoration-brand/50 underline-offset-4 hover:decoration-brand';

/** The width of the desk, and of the header and footer around it, so their edges line up. */
export const deskWidthClass = 'max-w-[101rem]';

/** The box of a form field. Each kind adds its own height and padding. */
export const fieldClass =
  'w-full rounded-lg border border-input bg-card text-base transition-colors hover:border-foreground/60 placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm';
