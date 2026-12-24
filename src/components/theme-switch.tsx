import { MoonIcon, SunIcon } from 'lucide-react';
import { setTheme, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/** The light and dark switch in the header: a real checkbox, whose knob is its ::before. */
export function ThemeSwitch() {
  const dark = useTheme() === 'dark';
  const iconClass = 'pointer-events-none absolute top-1/2 size-3.5 -translate-y-1/2';
  return (
    <label className="relative inline-flex cursor-pointer items-center max-lg:min-h-11">
      <span className="sr-only">Dark theme</span>
      <input
        type="checkbox"
        // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props -- `checked` says it
        role="switch"
        checked={dark}
        onChange={(event) => {
          setTheme(event.target.checked ? 'dark' : 'light');
        }}
        className="h-7 w-13 cursor-pointer appearance-none rounded-full border border-input bg-secondary transition-colors before:absolute before:top-1/2 before:left-[3px] before:size-5.5 before:-translate-y-1/2 before:rounded-full before:bg-card before:shadow-control before:transition-transform before:duration-250 before:ease-settle checked:before:translate-x-6 checked:before:bg-foreground forced-colors:before:bg-[ButtonText]"
      />
      <SunIcon
        aria-hidden="true"
        className={cn(
          iconClass,
          'left-[7px]',
          dark ? 'text-muted-foreground' : 'text-foreground forced-colors:text-[Canvas]',
        )}
      />
      <MoonIcon
        aria-hidden="true"
        className={cn(
          iconClass,
          'right-[7px]',
          dark ? 'text-background forced-colors:text-[Canvas]' : 'text-muted-foreground',
        )}
      />
    </label>
  );
}
