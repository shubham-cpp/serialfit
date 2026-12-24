import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

// Every test has a browser context of its own, so a sandbox cookie of its own.
const DEMO = '/?model=bv-varde25&serial=31000';
const GAP = 'gap.bv-varde25.fk001.30000-31999';
const OPEN_GAP = `/desk?kind=gap&issue=${GAP}`;

const queue = (page: Page) => page.getByRole('list', { name: /^Problems/ });
const tray = (page: Page) => page.getByRole('region', { name: /^Staged fixes/ });
const toast = (page: Page) => page.locator('[data-sonner-toast]');
const status = (page: Page, name: RegExp) =>
  page.getByRole('group', { name: 'Filter by status' }).getByRole('button', { name });

/** Picks "the later part already fits" and stages it. */
async function stageLaterPart(page: Page) {
  await page.getByRole('radio', { name: /already fits from BFB-30000/ }).check();
  await page.getByRole('button', { name: 'Stage this fix' }).click();
}

/** A phone shows the queue or a problem, not both. */
async function backToQueue(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('link', { name: 'All problems' }).click();
}

async function expectAnswers(page: Page, answers: Readonly<Record<string, number>>) {
  for (const [name, total] of Object.entries(answers)) {
    await expect(status(page, new RegExp(`^${name}`))).toHaveAccessibleName(`${name} ${total}`);
  }
}

test('the demo: six Unknown answers are fixed at the desk, and a reset brings them back', async ({
  page,
  isMobile,
}) => {
  await page.goto(DEMO);
  await expectAnswers(page, { Fits: 184, Replaced: 10, 'No fit': 74, Unknown: 6 });

  // From the answer to its problem.
  await status(page, /Unknown/).click();
  await page
    .getByRole('link', { name: /^Staff: open this problem/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fitment desk' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Gap: Brake pad (front left)' })).toBeVisible();

  // The other gaps of the machine are in the queue too.
  await backToQueue(page, isMobile);
  await page.getByRole('button', { name: 'Gaps 8' }).click();
  await expect(queue(page).getByRole('link')).toHaveCount(8);
  for (const position of [
    'Brake pad (front left)',
    'Brake pad (front right)',
    'Brake disc (front left)',
  ]) {
    await queue(page).getByRole('link').filter({ hasText: position }).click();
    await expect(page.getByRole('heading', { name: `Gap: ${position}` })).toBeVisible();
    await stageLaterPart(page);
    await expect(tray(page).getByRole('link', { name: `Gap: ${position}` })).toBeVisible();
    if (position !== 'Brake disc (front left)') {
      await backToQueue(page, isMobile);
      await expect(page.getByRole('button', { name: 'Gaps 8' })).toBeInViewport({ ratio: 1 });
    }
  }

  // Before and after, for all three.
  await expect(tray(page)).toContainText('6 answers will change. Closes 3 problems.');
  await expect(page.getByRole('row', { name: /^Unknown/ })).toHaveText(/6\s*0\s*−6/);
  await expect(page.getByRole('row', { name: /^Fits/ })).toHaveText(/184\s*187\s*\+3/);

  await page.getByRole('button', { name: 'Save 3 fixes' }).click();
  await expect(toast(page)).toContainText('6 answers changed for Brannvik Varde 25 at BFB-31000.');
  await expect(page.getByRole('heading', { name: 'Staged fixes' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'This problem is fixed' })).toBeVisible();

  await toast(page).getByRole('link', { name: 'See the answers' }).click();
  await expect(page).toHaveURL(DEMO);
  await expectAnswers(page, { Fits: 187, Replaced: 10, 'No fit': 77, Unknown: 0 });
  // Saved on the server, not only in the page.
  await page.reload();
  await expectAnswers(page, { Fits: 187, Unknown: 0 });

  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Reset demo data' })).toBeFocused();
  await expectAnswers(page, { Fits: 184, Replaced: 10, 'No fit': 74, Unknown: 6 });
});

test('a bulk fix does the same in one step', async ({ page }) => {
  await page.goto('/desk?kind=gap');
  for (const position of ['Brake pad (front left)', 'Brake pad (front right)', 'Brake disc']) {
    await page.getByRole('checkbox', { name: `Brannvik Varde 25, ${position}` }).check();
  }
  await page.getByLabel('Fix for 3 problems').selectOption('The later part already fits');
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Stage 3 fixes' }).click();
  await expect(tray(page)).toContainText('6 answers will change. Closes 3 problems.');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(tray(page)).toContainText('Nothing yet.');
  await page.getByRole('button', { name: 'Redo' }).click();
  await page.getByRole('button', { name: 'Save 3 fixes' }).click();
  await expect(toast(page)).toContainText('6 answers changed');
  await expect(page.getByRole('button', { name: 'Gaps 5' })).toBeVisible();
});

test('staged fixes survive a reload, and the keyboard takes them back', async ({ page }) => {
  await page.goto(OPEN_GAP);
  await stageLaterPart(page);
  await expect(tray(page).getByRole('listitem')).toHaveCount(1);
  await page.reload();
  await expect(tray(page).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('radio', { name: /already fits from/ })).toBeChecked();

  await page.keyboard.press('Control+z');
  await expect(tray(page).getByRole('listitem')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await expect(tray(page).getByRole('listitem')).toHaveCount(1);
});

test('Save stays in view under a long staged list', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone the panel is part of the page.');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/desk?kind=overlap');
  await page.getByRole('checkbox', { name: 'Select all' }).check();
  await page.getByLabel('Fix for 7 problems').selectOption('Both parts fit');
  await page.getByRole('button', { name: 'Stage 7 fixes' }).click();
  await expect(tray(page)).toContainText('Closes 7 problems.');
  await expect(page.getByRole('button', { name: 'Save 7 fixes' })).toBeInViewport({ ratio: 1 });
});

test('two tabs share the drafts, and a reset in one empties the other', async ({ page }) => {
  await page.goto(OPEN_GAP);
  const other = await page.context().newPage();
  await other.goto('/desk?kind=gap');
  await expect(queue(other).getByRole('link')).toHaveCount(8);
  await stageLaterPart(page);
  await expect(tray(other).getByRole('listitem')).toHaveCount(1);
  // A change in the other tab writes the whole session, the fix from this one included.
  await other.getByRole('checkbox', { name: /front right/ }).check();
  await page.reload();
  await expect(tray(page).getByRole('listitem')).toHaveCount(1);

  await other.getByRole('button', { name: 'Reset demo data' }).click();
  await other.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await expect(tray(page)).toContainText('Nothing yet.');

  // The message of a save goes too: its answers are the old ones again.
  await stageLaterPart(page);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await expect(tray(page)).toContainText('Saved.');
  await other.getByRole('button', { name: 'Reset demo data' }).click();
  await other.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await expect(tray(page)).toContainText('Nothing yet.');
});

test('back at the desk during a save, the fixed problem offers no fix', async ({ page }) => {
  const { promise: held, resolve: letGo } = Promise.withResolvers<undefined>();
  await page.route('**/api/fixes', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(OPEN_GAP);
  await stageLaterPart(page);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await page.getByRole('link', { name: 'About' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'About SerialFit' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Fitment desk' })).toBeVisible();
  letGo(undefined);
  await expect(page.getByRole('heading', { name: 'This problem is fixed' })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('on a phone, the filter that has the focus shows whole', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'A wide screen has room for all of them.');
  await page.goto('/desk');
  const conflicts = page.getByRole('button', { name: /^Conflicts/ });
  await page.getByRole('button', { name: /^Broken/ }).focus();
  await page.keyboard.press('Tab');
  await expect(conflicts).toBeFocused();
  await expect(conflicts).toBeInViewport({ ratio: 1 });
});

test('forced colours keep the open row and the timeline readable', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone shows the queue or a problem, not both.');
  await page.goto(OPEN_GAP);
  await expect(page.getByRole('radio').first()).toBeVisible();
  await page.emulateMedia({ forcedColors: 'active' });
  const edges = await queue(page)
    .locator('li > div')
    .evaluateAll((rows) => rows.map((row) => getComputedStyle(row).borderLeftColor));
  expect(edges.filter((edge) => edge === edges[0])).toHaveLength(1);
  // Computed styles keep the pattern that forced colours would not draw; this is what keeps it.
  await expect(page.locator('[class*="pattern-"]').first()).toHaveCSS(
    'forced-color-adjust',
    'none',
  );
});

test('a save in one tab leaves the queue of the other on the way back', async ({ page }) => {
  await page.goto(OPEN_GAP);
  const other = await page.context().newPage();
  await other.goto('/desk?kind=gap');
  await expect(queue(other).getByRole('link')).toHaveCount(8);
  await stageLaterPart(page);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await expect(toast(page)).toBeVisible();
  await expect(tray(other)).toContainText('Nothing yet.');
  // Playwright shows every page at once, so it never sends this event itself.
  await other.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await expect(other.getByRole('button', { name: 'Gaps 7' })).toBeVisible();
});

test('the queue works by keyboard alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard.');
  await page.goto('/desk?kind=gap');
  const links = queue(page).getByRole('link');
  await links.first().focus();
  await page.keyboard.press('j');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('x');
  await expect(page.getByRole('checkbox', { name: /front right/ })).toBeChecked();
  await page.keyboard.press('k');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Gap: Brake pad (front left)' })).toBeFocused();

  await page.getByRole('radio', { name: /still fits up to/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: /already fits from/ })).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(tray(page).getByRole('listitem')).toHaveCount(1);
});

test('a link to a problem far down the queue brings its row into view', async ({
  page,
  isMobile,
}) => {
  await page.goto('/desk?issue=bc.pt02574');
  await expect(page.getByRole('heading', { name: /^Broken replacement/ })).toBeVisible();
  if (isMobile) {
    // The queue is hidden until Back, and then the row has the focus.
    await backToQueue(page, isMobile);
    await expect(queue(page).locator('[data-issue="bc.pt02574"]')).toBeFocused();
  }
  await expect(queue(page).locator('[data-issue="bc.pt02574"]')).toBeInViewport();
});

test('hundreds of problems are all in reach', async ({ page }) => {
  await page.goto('/desk?issue=dup.qr-halden35.qr-halden35b');
  await page.getByRole('radio', { name: 'Two different machines' }).check();
  await page.getByRole('button', { name: 'Stage this fix' }).click();
  await expect(tray(page)).toContainText(/Opens \d{3} new problems/);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await expect(toast(page)).toBeVisible();
  await page.goto('/desk?kind=gap');
  await expect(page.getByRole('button', { name: /^Gaps \d{3}$/ })).toBeVisible();
  const links = queue(page).getByRole('link');
  expect(await links.count()).toBeGreaterThan(100);
  await links.last().focus();
  await expect(links.last()).toBeInViewport();
  await page.keyboard.press('k');
  await expect(links.nth(-2)).toBeFocused();
});

test('a failed save keeps the fixes and puts the problems back', async ({ page }) => {
  await page.route('**/api/fixes', (route) => route.abort());
  await page.goto(OPEN_GAP);
  await stageLaterPart(page);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await expect(tray(page).getByRole('alert')).not.toBeEmpty();
  await expectNoViolations(page);
  await expect(page.getByRole('button', { name: 'Save 1 fix' })).toBeVisible();
  // On a phone the queue is there, but hidden behind the problem.
  await expect(page.getByRole('button', { name: 'Gaps 8', includeHidden: true })).toHaveCount(1);
});

test('axe finds nothing on the queue and its bulk fixes', async ({ page }) => {
  // Six scans in one test: three states, two themes.
  test.slow();
  await page.goto('/desk');
  await expect(queue(page).getByRole('link').first()).toBeAttached();
  await expectNoViolations(page);

  // The bulk bar, with its error.
  await page.goto('/desk?kind=overlap');
  await page.getByRole('checkbox', { name: 'Select all' }).check();
  await page.getByLabel('Fix for 7 problems').selectOption({ index: 1 });
  await expectNoViolations(page);
  await page.getByRole('checkbox', { name: 'Select all' }).uncheck();
  await page.getByRole('checkbox', { name: 'Select all' }).check();
  await page.getByRole('button', { name: 'Stage 7 fixes' }).click();
  await expect(page.getByText('Pick a fix first.')).toBeVisible();
  await expectNoViolations(page);
});

test('axe finds nothing on each other kind of problem', async ({ page }) => {
  test.slow();
  for (const issue of [
    'dup.qr-halden35.qr-halden35b',
    'bc.pt02501',
    'bc.pt02301',
    'ov.bv-varde35.fk078.r00663.r00664',
  ]) {
    await page.goto(`/desk?issue=${issue}`);
    await expect(page.getByRole('radio').first()).toBeVisible();
    await expectNoViolations(page);
  }
});

test('axe finds nothing on a staged fix, a save and the reset dialog', async ({ page }) => {
  test.slow();
  await page.goto(OPEN_GAP);
  await stageLaterPart(page);
  await expect(page.getByRole('columnheader', { name: 'After' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await expect(toast(page)).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expectNoViolations(page);
});

test('the desk asks for nothing that is gone, and breaks no CSP rule', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(OPEN_GAP);
  await stageLaterPart(page);
  await page.getByRole('button', { name: 'Save 1 fix' }).click();
  await expect(toast(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This problem is fixed' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(errors).toEqual([]);
});

test('a save that is slow to answer asks for no preview of what it just saved', async ({
  page,
}) => {
  const previews: number[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith('/api/fixes/preview')) previews.push(response.status());
  });
  // The cookie of the save is in before the page hears of it, as when the body is slow to come.
  await page.route('**/api/fixes', async (route) => {
    const response = await route.fetch();
    // Longer than the pause before a preview (PREVIEW_DELAY_MS).
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fulfill({ response });
  });
  await page.goto(OPEN_GAP);
  await page.getByRole('radio', { name: /already fits from BFB-30000/ }).check();
  // Both clicks in the page itself, so Save always comes inside that pause.
  await page.evaluate(() => {
    const press = (text: string) => {
      for (const button of document.querySelectorAll('button')) {
        if (button.textContent.trim() === text) button.click();
      }
    };
    press('Stage this fix');
    setTimeout(press, 50, 'Save 1 fix');
  });
  await expect(toast(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This problem is fixed' })).toBeVisible();
  expect(previews).toEqual([]);
});

test('the desk never scrolls sideways', async ({ page }) => {
  await page.goto(OPEN_GAP);
  await stageLaterPart(page);
  for (const width of [320, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/desk', OPEN_GAP, '/desk?issue=dup.qr-halden35.qr-halden35b']) {
      await page.goto(path);
      await expect(tray(page).getByRole('listitem')).toHaveCount(1);
      await page.waitForLoadState('networkidle');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        `${path} at ${width}`,
      ).toBeLessThanOrEqual(0);
    }
  }
});

test('the intro of the desk shows while the desk still loads, and gets the focus', async ({
  page,
}) => {
  const chunk = Promise.withResolvers<undefined>();
  await page.route(/\/assets\/desk\.lazy-/, async (route) => {
    await chunk.promise;
    await route.continue();
  });
  const heading = page.getByRole('heading', { level: 1, name: 'Fitment desk' });
  const queue = page.getByRole('button', { name: /^Conflicts/ });

  await page.goto('/desk');
  await expect(heading).toBeVisible();
  await expect(queue).toBeHidden();
  chunk.resolve(undefined);
  await expect(queue).toBeVisible();
  await expect(heading).toBeVisible();

  await page.goto('/about');
  await page.getByRole('link', { name: 'Desk', exact: true }).click();
  await expect(queue).toBeVisible();
  await expect(heading).toBeFocused();
});
