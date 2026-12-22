import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';

const MACHINE = 'model=bv-varde25&serial=31000';

test('a part that does not exist is the not-found page', async ({ page }) => {
  await page.goto(`/parts/nope?${MACHINE}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Part not found' })).toBeVisible();
  await expect(page).toHaveTitle('Part not found · SerialFit');
});

test('the breadcrumb goes back to the same filters', async ({ page }) => {
  await page.goto(`/parts/pt00002?${MACHINE}&status=["unknown"]`);
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('6 of 274 answers.');
});

test('the look-up form checks its fields, then gives a reference', async ({ page }) => {
  await page.goto(`/parts/pt00002?${MACHINE}`);
  const name = page.getByLabel('Name');
  const email = page.getByLabel('Email');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription('Enter your name.');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expectNoViolations(page);

  await name.fill('Test Visitor');
  await email.fill('visitor@example.com');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('Your reference is');
  await expect(page.getByRole('heading', { name: 'Ask for a look-up' })).toBeFocused();
  await expectNoViolations(page);
});

for (const [name, path, status] of [
  ['that does not fit', `/parts/pt00001?${MACHINE}`, 'No fit'],
  ['that is unknown', `/parts/pt00002?${MACHINE}`, 'Unknown'],
  ['that is replaced', `/parts/pt00144?${MACHINE}`, 'Replaced'],
  ['in an overlap', '/parts/pt00253?model=bv-varde35&serial=38000', 'Unknown'],
  ['on twin records', '/parts/pt00910?model=qr-halden35&serial=25000', 'Unknown'],
] as const) {
  test(`axe finds no violations on a part ${name}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('SF-');
    const answer = page.getByRole('region', { name: /^On / });
    await expect(answer.getByText(status, { exact: true })).toBeVisible();
    await expectNoViolations(page);
  });
}
