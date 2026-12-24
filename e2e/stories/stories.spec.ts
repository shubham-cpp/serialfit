import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

type Entry = Readonly<{ id: string; type: string; title: string; name: string }>;
type Finished = Readonly<{
  status: string;
  reporters: readonly Readonly<{ type: string; status: string; result: unknown }>[];
}>;
type PreviewWindow = Window & {
  __STORYBOOK_ADDONS_CHANNEL__: { on: (event: string, listener: (data: unknown) => void) => void };
  finished?: Finished;
  failures?: string[];
};

/**
 * Storybook ends a story with `storyFinished` and `status: 'success'` even when it did not render or
 * its interactions failed. It reports those failures only as events of their own.
 */
const FAILURES = [
  'storyMissing',
  'storyErrored',
  'storyThrewException',
  'playFunctionThrewException',
  'unhandledErrorsWhilePlaying',
];

const ROOT = 'storybook-static';
const index = JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8')) as {
  entries: Record<string, Entry>;
};

for (const { id, type, title, name } of Object.values(index.entries)) {
  if (type !== 'story') continue;
  for (const colorScheme of ['light', 'dark'] as const)
  // The a11y addon runs axe after the story and its interactions, and Storybook reports both.
  {
    test(`${title}: ${name} (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.route('**/*', (route) =>
        route.fulfill({ path: join(ROOT, new URL(route.request().url()).pathname) }),
      );
      await page.addInitScript((events) => {
        const target = window as unknown as PreviewWindow;
        let channel: PreviewWindow['__STORYBOOK_ADDONS_CHANNEL__'];
        // Listen from the moment the channel exists, so that no event is missed.
        Object.defineProperty(target, '__STORYBOOK_ADDONS_CHANNEL__', {
          configurable: true,
          get: () => channel,
          set: (value: typeof channel) => {
            channel = value;
            target.failures = [];
            for (const event of events) {
              channel.on(event, (data) => {
                const { message } = (Array.isArray(data) ? data[0] : data) as { message?: string };
                target.failures?.push(`${event}: ${message ?? JSON.stringify(data)}`);
              });
            }
            channel.on('storyFinished', (data) => {
              target.finished = data as Finished;
            });
          },
        });
      }, FAILURES);
      await page.goto(`/iframe.html?id=${id}&viewMode=story`);
      // A story that is missing or does not render may never finish.
      await page.waitForFunction(() => {
        const target = window as unknown as PreviewWindow;
        return target.finished ?? target.failures?.length;
      });
      const { finished, failures } = await page.evaluate(() => {
        const target = window as unknown as PreviewWindow;
        return { finished: target.finished, failures: target.failures };
      });
      expect(failures).toEqual([]);
      if (!finished) throw new Error('The story did not finish.');
      const a11y = finished.reporters.find((reporter) => reporter.type === 'a11y');
      const { violations = null } = (a11y?.result ?? {}) as { violations?: unknown[] };
      expect({ story: finished.status, a11y: a11y?.status, violations }).toEqual({
        story: 'success',
        a11y: 'passed',
        violations: [],
      });
    });
  }
}
