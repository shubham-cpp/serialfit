import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://127.0.0.1:${port}`;

// @playwright/test must match the playwright-driver version in flake.lock, whose Chromium we use.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/app',
  // They have a config of their own.
  testIgnore: 'stories/**',
  timeout: 20_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    // The built app and the API on one port, as on Vercel (server/local.ts). CI builds in a step
    // of its own and tests that build.
    command: `${process.env.CI ? '' : 'pnpm build && '}pnpm start`,
    env: { PORT: String(port) },
    url: `${baseURL}/api/healthz`,
    reuseExistingServer: false,
  },
});
