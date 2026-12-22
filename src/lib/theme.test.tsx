import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeSwitch } from '@/components/theme-switch';
import { THEME_KEY } from './theme';

const root = document.documentElement;
let systemDark = false;
const systemListeners = new Set<() => void>();

function setSystem(dark: boolean) {
  systemDark = dark;
  for (const listener of systemListeners) listener();
}

beforeEach(() => {
  systemDark = false;
  jest.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        get matches() {
          return systemDark;
        },
        addEventListener: (_type: string, listener: () => void) => systemListeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) =>
          systemListeners.delete(listener),
      }) as unknown as MediaQueryList,
  );
  document.head.innerHTML = `
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#fff" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#000" media="(prefers-color-scheme: dark)">`;
});
afterEach(() => {
  document.head.innerHTML = '';
  delete root.dataset.theme;
  localStorage.clear();
  jest.restoreAllMocks();
});

const themeSwitch = () => screen.getByRole('switch', { name: 'Dark theme' });
const barMedia = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) =>
    meta.getAttribute('media'),
  );
const colorScheme = () =>
  document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content;

test('without a choice the switch follows the system, also when it changes', () => {
  render(<ThemeSwitch />);
  expect(themeSwitch()).not.toBeChecked();
  act(() => {
    setSystem(true);
  });
  expect(themeSwitch()).toBeChecked();
  expect(root).not.toHaveAttribute('data-theme');
});

test('a choice is stored and wins over the system', async () => {
  render(<ThemeSwitch />);
  await userEvent.click(themeSwitch());
  expect(themeSwitch()).toBeChecked();
  expect(root).toHaveAttribute('data-theme', 'dark');
  expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  expect(colorScheme()).toBe('dark');
  expect(barMedia()).toEqual(['not all', 'all']);
});

test('choosing what the system has follows the system again', async () => {
  render(<ThemeSwitch />);
  await userEvent.click(themeSwitch());
  await userEvent.click(themeSwitch());
  expect(themeSwitch()).not.toBeChecked();
  expect(root).not.toHaveAttribute('data-theme');
  expect(localStorage.getItem(THEME_KEY)).toBeNull();
  expect(colorScheme()).toBe('light dark');
  expect(barMedia()).toEqual(['(prefers-color-scheme: light)', '(prefers-color-scheme: dark)']);
});

test('a choice in another tab arrives here, and a value that is no theme counts as none', () => {
  render(<ThemeSwitch />);
  const arrive = (key: string | null, newValue: string | null) => {
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
    });
  };
  arrive(THEME_KEY, 'dark');
  expect(themeSwitch()).toBeChecked();
  arrive('another.key', 'light');
  expect(themeSwitch()).toBeChecked();
  arrive(THEME_KEY, 'purple');
  expect(themeSwitch()).not.toBeChecked();
  arrive(THEME_KEY, 'dark');
  arrive(null, null);
  expect(themeSwitch()).not.toBeChecked();
});

test('with storage blocked the switch still works', async () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Blocked');
  });
  render(<ThemeSwitch />);
  await userEvent.click(themeSwitch());
  expect(root).toHaveAttribute('data-theme', 'dark');
});
