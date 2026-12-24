import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** No violations of any severity in either theme, once fades have ended: a half-faded text has no real contrast. */
export async function expectNoViolations(page: Page) {
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.evaluate(() =>
      Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
    );
    const { violations } = await new AxeBuilder({ page })
      // WCAG 2.2 AA, 2.5.8. The only rule for it, and off by default.
      .options({ rules: { 'target-size': { enabled: true } } })
      .analyze();
    expect(violations, colorScheme).toEqual([]);
  }
}
