import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

const DEMO = '/?model=bv-varde25&serial=31000';
const summary = (page: Page) => page.getByRole('main').getByRole('status');
const status = (page: Page, name: RegExp) =>
  page.getByRole('group', { name: 'Filter by status' }).getByRole('button', { name });

test('the demo flow goes from a machine to a gap and on to the desk', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Make and model').selectOption({ label: 'Brannvik Varde 25' });
  await page.getByLabel('Serial number').fill('bfb 31000');
  await page.getByRole('button', { name: 'Check fit' }).click();
  await expect(page).toHaveURL(DEMO);
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');

  await expect(status(page, /Unknown/)).toHaveAccessibleName('Unknown 6');
  await status(page, /Unknown/).click();
  await expect(summary(page)).toHaveText('6 of 274 answers.');
  await expect(page.getByText('Unknown means the records are missing or disagree.')).toBeVisible();
  // Six answers, but three problems: each is linked once.
  await expect(page.getByRole('link', { name: /^Staff: open this problem/ })).toHaveCount(3);

  // The part is used on both sides, with an answer for each.
  const part = page.getByRole('link', { name: 'SF-BRK-00002', exact: true });
  await expect(part).toHaveCount(2);
  await part.first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('SF-BRK-00002');
  await expect(page).toHaveTitle('SF-BRK-00002 on Brannvik Varde 25 · SerialFit');

  // The drawing and the table under it both show the gap.
  await expect(page.getByText('Gap:', { exact: true })).toBeVisible();
  const gap = page.getByRole('row').filter({ hasText: 'No part recorded' });
  await expect(gap).toContainText('BFB-30000 to BFB-31999');
  await expect(gap).toContainText('Your serial');

  await page.getByRole('button', { name: 'Ask for a look-up' }).click();
  await expect(page.getByRole('heading', { name: 'Ask for a look-up' })).toBeFocused();
  await expect(page.getByLabel('Name')).toBeInViewport();

  await page.getByRole('link', { name: /^Staff: open this problem/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fitment desk' })).toBeFocused();
  expect(new URL(page.url()).searchParams.get('issue')).toBe('gap.bv-varde25.fk001.30000-31999');
});

test('one click shows the example', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^Try an example/ }).click();
  await expect(page).toHaveURL(DEMO);
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
});

test('a link restores the whole state, and Back and Forward walk through it', async ({
  page,
  isMobile,
}) => {
  await page.goto(`${DEMO}&status=["unknown"]&q=brake&sort=part&order=desc`);
  // The highest part number comes first.
  await expect(
    page
      .getByRole('main')
      .getByRole('link', { name: /^SF-BRK/ })
      .first(),
  ).toHaveText('SF-BRK-00008');
  await expect(page.getByLabel('Make and model')).toHaveValue('bv-varde25');
  await expect(page.getByLabel('Serial number')).toHaveValue('BFB-31000');
  await expect(page.getByRole('searchbox')).toHaveValue('brake');
  await expect(status(page, /Unknown/)).toHaveAttribute('aria-pressed', 'true');
  if (isMobile) {
    await page.getByRole('button', { name: 'Filters (2)' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filter and sort' });
    await expect(sheet.getByLabel('Sort by')).toHaveValue('part');
    await expect(sheet.getByLabel('Order')).toHaveValue('desc');
  } else {
    await expect(page.getByRole('columnheader', { name: 'Part number' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  }

  await page.goto(DEMO);
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
  await status(page, /Replaced/).click();
  await expect(summary(page)).toHaveText('10 of 274 answers.');
  await status(page, /Unknown/).click();
  await expect(summary(page)).toHaveText('16 of 274 answers.');
  await page.goBack();
  await expect(summary(page)).toHaveText('10 of 274 answers.');
  await expect(status(page, /Unknown/)).toHaveAttribute('aria-pressed', 'false');
  await page.goBack();
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
  await page.goForward();
  await expect(summary(page)).toHaveText('10 of 274 answers.');
});

test('parameters that are not valid are dropped', async ({ page }) => {
  await page.goto(`${DEMO}&status=["nope"]&sort=price&order=up&category=${'x'.repeat(200)}`);
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);

  await page.goto('/?model=../../etc&serial=<script>');
  await expect(page.getByRole('heading', { name: 'What the answers mean' })).toBeVisible();
});

test('a serial with its prefix gets its one spelling in the address', async ({ page }) => {
  await page.goto('/?model=bv-varde25&serial=BFB-31000');
  await expect(page).toHaveURL(DEMO);
});

// Larger text makes every row taller than the list expects, as another font does.
for (const fontSize of ['16px', '20px']) {
  test(`only the rows near the screen are in the page, and Back returns to the same place (${fontSize} text)`, async ({
    page,
  }) => {
    await page.goto(DEMO);
    await page.addStyleTag({ content: `html { font-size: ${fontSize} }` });
    await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
    const links = page.getByRole('main').getByRole('link', { name: /^SF-/ });
    await expect(links.first()).toBeVisible();
    expect(await links.count()).toBeLessThan(120);

    await page.evaluate(() => {
      window.scrollTo(0, 6000);
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(5000);
    // The first part well inside the screen, once the list has drawn the rows of this place.
    let name = '';
    let href = '';
    await expect(async () => {
      for (const link of await links.all()) {
        const box = await link.boundingBox({ timeout: 500 });
        if (!box || box.y < 100 || box.y > 600) continue;
        name = (await link.textContent()) ?? '';
        href = (await link.getAttribute('href')) ?? '';
        break;
      }
      expect(href).not.toBe('');
    }).toPass();
    // By its address, which has the position: the same part can be in the list twice.
    const link = page.locator(`a[href="${href}"]`);
    const topOf = async () => (await link.boundingBox())?.y ?? Infinity;
    const before = await topOf();
    await link.click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
    await page.goBack();
    await expect(link).toBeInViewport();
    await expect.poll(async () => Math.abs((await topOf()) - before)).toBeLessThan(5);
  });
}

test('the desktop table says how it is sorted', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Small screens have cards, and sort in the filter sheet.');
  await page.goto(DEMO);
  const header = page.getByRole('columnheader', { name: 'Part number' });
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await expect(page).toHaveURL(`${DEMO}&sort=part&order=desc`);
});

test('the filter sheet works by keyboard alone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Wide screens show these filters in the page.');
  await page.goto(DEMO);
  const open = page.getByRole('button', { name: /^Filters/ });
  await open.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Filter and sort' });
  await expect(sheet).toBeVisible();
  await expectNoViolations(page);

  // The page behind the sheet is out of reach: Tab goes through the sheet and the browser's own bar.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(
      await sheet.evaluate(
        (node) => node.contains(document.activeElement) || document.activeElement === document.body,
      ),
    ).toBe(true);
  }

  const category = sheet.getByLabel('Category');
  while (!(await category.evaluate((node) => node === document.activeElement))) {
    await page.keyboard.press('Tab');
  }
  // Typing in a closed select picks the option.
  await page.keyboard.type('Brake');
  await expect(page).toHaveURL(/category=/);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeFocused();
  await expect(summary(page)).not.toHaveText('274 answers covering 232 parts.');
});

test('axe finds no violations in the results', async ({ page }) => {
  await page.goto(DEMO);
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
  await expectNoViolations(page);
});

test('axe finds no violations with a serial that is not valid', async ({ page }) => {
  await page.goto('/?model=bv-varde25&serial=99');
  await expect(page.getByLabel('Serial number')).toHaveAttribute('aria-invalid', 'true');
  await expectNoViolations(page);
});

test('a focused row is never under the bar that stays at the top', async ({ page }) => {
  await page.goto(DEMO);
  await expect(summary(page)).toHaveText('274 answers covering 232 parts.');
  const links = page.getByRole('main').getByRole('link', { name: /^SF-/ });
  // The count can show before the rows, and until they are there the page is too short to scroll.
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo(0, 2000);
        return window.scrollY;
      }),
    )
    .toBeGreaterThan(1500);
  // From a row on the screen, backwards past the top edge.
  await expect(async () => {
    for (const link of await links.all()) {
      const box = await link.boundingBox({ timeout: 500 });
      if (box && box.y > 200 && box.y < 500) {
        await link.focus({ timeout: 500 });
        return;
      }
    }
    throw new Error('no row on the screen');
  }).toPass();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    const covered = await page.evaluate(() => {
      const focused = document.activeElement;
      const box = focused?.getClientRects()[0];
      if (!focused || !box) return 'nothing focused';
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return top && (focused.contains(top) || top.contains(focused)) ? null : focused.textContent;
    });
    expect(covered).toBeNull();
  }
});

test('the page never scrolls sideways', async ({ page }) => {
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of [DEMO, '/parts/pt00002' + DEMO.slice(1), '/parts/pt02501' + DEMO.slice(1)]) {
      await page.goto(path);
      await expect(page.getByRole('main').getByText(/SF-/).first()).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        `${path} at ${width}`,
      ).toBeLessThanOrEqual(0);
    }
  }
});
