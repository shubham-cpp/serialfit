/**
 * Joins class names, without the empty ones. Not shadcn's `cn`: resolving conflicts would add 10.6 kB
 * to the first load (docs/performance.md). So mark a class that overrides the component's own with `!`.
 */
export const cn = (...classes: (string | false | null | undefined)[]) =>
  classes.filter(Boolean).join(' ');
