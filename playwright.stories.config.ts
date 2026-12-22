import { defineConfig, devices } from '@playwright/test';

/** Opens every story of the built Storybook. Run after `pnpm build-storybook`. No server needed. */
export default defineConfig({
  testDir: 'e2e/stories',
  // Each run empties its own folder: both suites can run at the same time.
  outputDir: 'test-results/stories',
  timeout: 20_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost', trace: 'retain-on-failure' },
});
