import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';

test('the shell loads with nav, main and disclaimer', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Fit check' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Fit check' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(page.getByRole('contentinfo')).toContainText('Independent portfolio demo');
});

test('the skip link moves focus to main by keyboard', async ({ page }) => {
  await page.goto('/');
  // The page draws after its script ran. A Tab before that would find nothing to focus.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  // sr-only leaves a 1px box that Playwright counts as visible, so check the real size.
  expect((await skip.boundingBox())?.width).toBeGreaterThan(50);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveURL('/');
});

test('each page has its own title', async ({ page }) => {
  for (const [path, title] of [
    ['/', 'Fit check · SerialFit'],
    ['/desk', 'Fitment desk · SerialFit'],
    ['/about', 'About · SerialFit'],
    ['/no-such-page', 'Page not found · SerialFit'],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('title')).toHaveCount(1);
    await expect(page.locator('head > title')).toHaveCount(1);
  }
});

test('keyboard navigation moves focus to the new page heading', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'About SerialFit' })).toBeFocused();
  await expect(page).toHaveTitle('About · SerialFit');
});

test('the desk chunk loads only when the desk is opened', async ({ page }) => {
  const deskChunk = /\/assets\/desk-app-[^/]+\.js$/;
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Fit check' })).toBeVisible();
  expect(requested.filter((url) => deskChunk.test(url))).toEqual([]);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Desk' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fitment desk' })).toBeVisible();
  expect(requested.filter((url) => deskChunk.test(url))).toHaveLength(1);
});

for (const path of ['/', '/desk', '/about', '/no-such-page']) {
  test(`axe finds no violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });
}

test('every stop of the Tab key shows its focus', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard.');
  const machine = '?model=bv-varde25&serial=31000';
  for (const path of ['/', `/${machine}`, `/parts/pt00002${machine}`, '/desk', '/no-such-page']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const problem = await page.evaluate(() => {
        const focused = document.activeElement;
        // Past the last control: the browser's own.
        if (!focused || focused === document.body) return null;
        // A card's link draws the outline around the whole card, with ::after.
        const shown = [null, '::after'].some((part) => {
          const { outlineStyle, outlineWidth } = getComputedStyle(focused, part);
          return outlineStyle !== 'none' && Number.parseFloat(outlineWidth) >= 2;
        });
        return shown ? null : focused.outerHTML;
      });
      expect(problem, path).toBeNull();
    }
  }
});

test('wider text spacing on a narrow screen never scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/?model=bv-varde25&serial=31000', '/desk', '/about']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    // The values of WCAG 1.4.12.
    await page.addStyleTag({
      content:
        '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }' +
        'p { margin-bottom: 2em !important }',
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      path,
    ).toBeLessThanOrEqual(0);
  }
});

test('with reduced motion nothing moves for longer than a blink', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/desk');
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  const longest = await page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll('*')].flatMap((element) => {
        const { animationName, animationDuration, transitionDuration } = getComputedStyle(element);
        return [
          animationName === 'none' ? 0 : Number.parseFloat(animationDuration),
          ...transitionDuration.split(',').map(parseFloat),
        ];
      }),
    ),
  );
  expect(longest).toBeLessThan(0.01);
});

test('the pages run under the production CSP without a violation', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text());
  });
  for (const path of ['/', '/desk', '/about', '/no-such-page']) {
    const response = await page.goto(path);
    expect(response?.headers()['content-security-policy']).toContain("script-src 'self'");
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(violations).toEqual([]);
});

test('the test server answers /api next to the app, with the same headers', async ({ request }) => {
  const res = await request.get('/api/healthz');
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: 'ok', version: 2 });
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
});
