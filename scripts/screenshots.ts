/**
 * The pictures of the README: `pnpm build && pnpm screenshots` writes them to docs/screenshots.
 * It walks through the demo, so it stops when a step no longer works. `PORT` picks another port.
 * On one machine every run writes the same bytes. The app uses the system's font, so another
 * machine may draw the text differently.
 */
import { mkdirSync, statSync } from 'node:fs';
import { chromium, type Locator, type Page } from '@playwright/test';
import { withServer } from './serve-build.ts';

const OUT = 'docs/screenshots';
const MACHINE = 'model=bv-varde25&serial=31000';
const GAP = 'gap.bv-varde25.fk001.30000-31999';
// The README shows a picture about 840 px wide, so a narrower page has larger text there.
const DESKTOP = { viewport: { width: 1080, height: 900 }, deviceScaleFactor: 2 };
// The desk needs the width for its three columns.
const WIDE = { width: 1280, height: 800 };
const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};

/** `last` is the lowest thing to show: the picture ends just below it. */
async function shoot(page: Page, name: string, last?: Locator) {
  await page.waitForLoadState('networkidle');
  const path = `${OUT}/${name}.png`;
  const box = await last?.boundingBox();
  const { width, height } = page.viewportSize() ?? DESKTOP.viewport;
  await page.screenshot({
    path,
    animations: 'disabled',
    caret: 'hide',
    clip: { x: 0, y: 0, width, height: box ? Math.ceil(box.y + box.height) + 8 : height },
  });
  console.log(path, `${Math.round(statSync(path).size / 1000)} kB`);
}

async function stageDemoFixes(page: Page) {
  await page.goto('/desk?kind=gap');
  for (const position of ['Brake pad (front left)', 'Brake pad (front right)', 'Brake disc'])
    await page.getByRole('checkbox', { name: `Brannvik Varde 25, ${position}` }).check();
  await page.getByLabel('Fix for 3 problems').selectOption('The later part already fits');
  await page.getByRole('button', { name: 'Stage 3 fixes' }).click();
  await page.getByText('6 answers will change. Closes 3 problems.').waitFor();
}

mkdirSync(OUT, { recursive: true });
await withServer(process.env.PORT ?? '4181', async (baseURL) => {
  const browser = await chromium.launch({
    // Without these a few pixels differ from run to run.
    args: ['--disable-gpu', '--disable-partial-raster', '--num-raster-threads=1'],
  });
  try {
    const page = await browser.newPage({ baseURL, ...DESKTOP });
    await page.goto(`/?${MACHINE}&status=["unknown"]`);
    await page.getByText('6 of 274 answers.').first().waitFor();
    // Both brake pads: the first four of the six.
    const lastPad = page.getByRole('row').filter({ hasText: 'SF-BRK-00003' }).last();
    await shoot(page, 'fit-check', lastPad);

    await page.goto(`/parts/pt00002?${MACHINE}`);
    await page.getByRole('row').filter({ hasText: 'No part recorded' }).waitFor();
    await shoot(page, 'part-page', page.getByRole('table', { name: 'Serial ranges' }));

    await page.setViewportSize(WIDE);
    await stageDemoFixes(page);
    await page.goto(`/desk?kind=gap&issue=${GAP}`);
    await page.getByRole('heading', { name: 'Gap: Brake pad (front left)' }).waitFor();
    await page.getByText('6 answers will change. Closes 3 problems.').waitFor();
    await shoot(page, 'desk', page.getByText('Both parts become No fit for these serials.'));

    await page.getByRole('button', { name: 'Save 3 fixes' }).click();
    const toast = page.locator('[data-sonner-toast]');
    await toast.getByText('6 answers changed for Brannvik Varde 25 at BFB-31000.').waitFor();
    await page.setViewportSize(DESKTOP.viewport);
    await page.getByRole('link', { name: 'See Brannvik Varde 25 at BFB-31000' }).click();
    await page.getByRole('button', { name: 'Unknown 0' }).waitFor();
    // A toast covers the corner of the page for some seconds.
    await toast.waitFor({ state: 'detached' });
    const lastDisc = page.getByRole('row').filter({ hasText: 'SF-BRK-00008' }).first();
    await shoot(page, 'fit-check-saved', lastDisc);

    const phone = await browser.newPage({ baseURL, ...PHONE });
    await phone.goto(`/?${MACHINE}`);
    await phone.getByText('274 answers covering 232 parts.').first().waitFor();
    await shoot(phone, 'fit-check-phone');

    await phone.goto('/desk?kind=gap');
    await phone.getByRole('button', { name: 'Gaps 8' }).waitFor();
    await shoot(phone, 'desk-phone');
  } finally {
    await browser.close();
  }
});
