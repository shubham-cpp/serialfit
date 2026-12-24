/**
 * Light or dark. The system decides until the visitor flips the switch. The choice is the
 * `data-theme` attribute of <html>: a script in index.html sets it before the first paint, and
 * the CSS turns it into a `color-scheme`, which picks one side of every light-dark() colour.
 */
import { useSyncExternalStore } from 'react';
import * as z from 'zod/mini';

/** index.html reads this key too. */
export const THEME_KEY = 'serialfit.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const ThemeSchema = z.enum(['light', 'dark']);
export type Theme = z.infer<typeof ThemeSchema>;

/** Anything but one of our two words counts as no choice. */
function parseTheme(value: unknown): Theme | null {
  const parsed = ThemeSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const systemTheme = (): Theme => (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light');
const currentTheme = (): Theme =>
  parseTheme(document.documentElement.dataset.theme) ?? systemTheme();

/** null: follow the system. */
function show(choice: Theme | null) {
  const root = document.documentElement;
  // Without this every control would fade to its new colour at its own speed.
  root.toggleAttribute('data-theme-changing', true);
  if (choice) root.dataset.theme = choice;
  else delete root.dataset.theme;
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute('content', choice ?? 'light dark');
  syncBrowserBar();
  // Reading a style applies the new colours now, while transitions are off.
  window.getComputedStyle(document.body).getPropertyValue('color');
  setTimeout(() => {
    root.removeAttribute('data-theme-changing');
  }, 1);
}

/** The colour of a phone's address bar follows a choice too, not only the system. */
export function syncBrowserBar() {
  const choice = parseTheme(document.documentElement.dataset.theme);
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  for (const [index, theme] of (['light', 'dark'] as const).entries()) {
    metas[index]?.setAttribute(
      'media',
      choice === null ? `(prefers-color-scheme: ${theme})` : choice === theme ? 'all' : 'not all',
    );
  }
}

const listeners = new Set<() => void>();

/** Choosing what the system has anyway drops the choice, so the page follows the system again. */
export function setTheme(theme: Theme) {
  const choice = theme === systemTheme() ? null : theme;
  show(choice);
  try {
    if (choice) localStorage.setItem(THEME_KEY, choice);
    else localStorage.removeItem(THEME_KEY);
  } catch {
    // Blocked: the choice lasts until the page is closed.
  }
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  const system = window.matchMedia(DARK_QUERY);
  const onStorage = (event: StorageEvent) => {
    // The key is null when the other tab cleared all of the storage.
    if (event.key !== THEME_KEY && event.key !== null) return;
    show(parseTheme(event.newValue));
    onChange();
  };
  listeners.add(onChange);
  system.addEventListener('change', onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    system.removeEventListener('change', onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, currentTheme);
