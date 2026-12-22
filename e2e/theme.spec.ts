import { expect, test, type Page } from '@playwright/test';

const LIGHT = 'rgb(250, 250, 248)';
const DARK = 'rgb(20, 20, 19)';

const themeSwitch = (page: Page) => page.getByRole('switch', { name: 'Dark theme' });
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

for (const [colorScheme, colour] of [
  ['light', LIGHT],
  ['dark', DARK],
] as const) {
  test(`a first visit has the ${colorScheme} theme of the system`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await expect(themeSwitch(page)).toBeChecked({ checked: colorScheme === 'dark' });
    expect(await background(page)).toBe(colour);
  });
}

test('the switch works by keyboard, and its choice is still there after a reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await themeSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(themeSwitch(page)).toBeChecked();
  expect(await background(page)).toBe(DARK);

  await page.reload();
  await expect(themeSwitch(page)).toBeChecked();
  expect(await background(page)).toBe(DARK);
});

test('a stored choice is on the page before the app runs, so nothing flashes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    localStorage.setItem('serialfit.theme', 'dark');
  });
  // Only the HTML and the stylesheet are left. The app cannot have set the theme.
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#root')).toBeEmpty();
  expect(await background(page)).toBe(DARK);
  // What the browser paints before the stylesheet is there.
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
});

test('a choice in one tab changes the other', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const other = await context.newPage();
  await other.emulateMedia({ colorScheme: 'light' });
  await other.goto('/about');
  await themeSwitch(other).click();
  await expect(themeSwitch(page)).toBeChecked();
  expect(await background(page)).toBe(DARK);
});
