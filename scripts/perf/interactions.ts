/**
 * Measures the app's own work: how long a click takes to show, what React renders for it, and how
 * many elements are in the page with and without virtual lists. The tables in docs/performance.md
 * come from here. `pnpm perf` builds what it needs into .tmp/perf and leaves dist/ alone.
 * Close other programs first: it takes a few minutes, one page at a time.
 */
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import express from 'express';
import { build, type Plugin } from 'vite';
import { createApp } from '../../server/app.ts';

declare global {
  // What the page collects between two steps.
  var perf: { events: number[]; commits: number[] };
}

const RUNS = 5;
const CPU_SLOWDOWN = 4;
const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const RESULTS = '/?model=bv-varde25&serial=31000';
const DESK = '/desk?kind=gap&issue=gap.bv-varde25.fk001.30000-31999';

type Sample = { event: number; commits: number; total: number; longest: number };

/** Changes one piece of a source file for a build, and fails when the piece is not there. */
function replaceIn(file: string, from: string, to: string): Plugin {
  let found = false;
  return {
    name: `replace-in-${file}`,
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith(file)) return null;
      found = code.includes(from);
      return code.replace(from, to);
    },
    buildEnd() {
      if (!found) throw new Error(`"${from}" is not in ${file}. Update scripts/perf.`);
    },
  };
}

/** React's profiling build, with a Profiler around the whole app. */
const profiler = [
  replaceIn(
    'src/main.tsx',
    '<StrictMode>',
    '<StrictMode><Profiler id="app" onRender={(_id, _phase, ms) => globalThis.perf.commits.push(ms)}>',
  ),
  replaceIn('src/main.tsx', '</StrictMode>', '</Profiler></StrictMode>'),
  replaceIn('src/main.tsx', 'import { lazy,', 'import { Profiler, lazy,'),
];
/** The same lists, but with every row in the page. */
const allRows = [
  replaceIn('src/features/fit-check/use-group-virtualizer.ts', 'overscan: 8', 'overscan: 1e6'),
  replaceIn('src/features/desk/issue-list.tsx', 'overscan: 8', 'overscan: 1e6'),
];

/** Builds the app and serves it with the API. Returns its address. */
async function serve(name: string, plugins: Plugin[], profiling: boolean) {
  const outDir = fileURLToPath(new URL(`../../.tmp/perf/${name}`, import.meta.url));
  await build({
    logLevel: 'error',
    plugins,
    resolve: { alias: profiling ? { 'react-dom/client': 'react-dom/profiling' } : {} },
    build: { outDir, emptyOutDir: true },
  });
  const app = express();
  app.use(createApp({ latencyMs: 0, secureCookie: false, log: () => undefined }));
  app.use(express.static(outDir, { index: false }));
  app.get('/{*path}', (_req, res) => {
    // `root`, or the folder .tmp, whose name starts with a dot, would make it a 404.
    res.sendFile('index.html', { root: outDir });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

const browser = await chromium.launch();

async function openPage(viewport: (typeof SIZES)[number]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.addInitScript(() => {
    globalThis.perf = { events: [], commits: [] };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceEventTiming[])
        if (entry.interactionId) globalThis.perf.events.push(entry.duration);
    }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
  return page;
}

const resultsReady = (page: Page) =>
  page.getByRole('main').getByText('274 answers covering 232 parts.', { exact: true }).waitFor();
const deskReady = (page: Page) => page.getByRole('radio').first().waitFor();

/** One pass through the app. `record` gets what each step cost. */
async function walk(page: Page, url: string, record: (step: string, sample: Sample) => void) {
  const step = async (name: string, act: () => Promise<unknown>, done?: () => Promise<unknown>) => {
    await page.evaluate(() => {
      // Not there yet before the first page.
      globalThis.perf = { events: [], commits: [] };
    });
    await act();
    await done?.();
    // Later renders and the last events belong to the step too.
    await page.waitForTimeout(450);
    const { events, commits } = await page.evaluate(() => globalThis.perf);
    record(name, {
      event: Math.max(0, ...events),
      commits: commits.length,
      total: commits.reduce((sum, ms) => sum + ms, 0),
      longest: Math.max(0, ...commits),
    });
  };
  const main = page.getByRole('main');
  const unknown = page.getByRole('button', { name: /^Unknown/ });

  await step(
    'Results: first load, 274 answers',
    () => page.goto(url + RESULTS),
    () => resultsReady(page),
  );
  await step(
    'Results: filter by Unknown',
    () => unknown.click(),
    () => main.getByText('6 of 274 answers.').waitFor(),
  );
  await step(
    'Results: remove that filter',
    () => unknown.click(),
    () => resultsReady(page),
  );
  await step(
    'Results: type "brake"',
    () => page.getByRole('searchbox').pressSequentially('brake', { delay: 60 }),
    () => main.getByText(/ of 274 answers/).waitFor(),
  );
  await page.goto(url + RESULTS);
  await resultsReady(page);
  await page.waitForTimeout(300);
  await step('Results: scroll 3000 px', async () => {
    for (let turn = 0; turn < 10; turn++) {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(30);
    }
  });
  await step(
    'Desk: open with a problem',
    () => page.goto(url + DESK),
    () => deskReady(page),
  );
  await step(
    'Desk: pick a fix and stage it',
    async () => {
      await page.getByRole('radio', { name: /already fits from/ }).check();
      await page.getByRole('button', { name: 'Stage this fix' }).click();
    },
    () =>
      page
        .getByText(/will change/)
        .first()
        .waitFor(),
  );
  // On a phone the queue is hidden while a problem is open.
  const selectAll = page.getByRole('checkbox', { name: 'Select all' });
  if (!(await selectAll.isVisible())) return;
  await step('Desk: select all 8 gaps', () => selectAll.check());
  await step('Desk: undo', () => page.getByRole('button', { name: 'Undo' }).click());
}

function median(values: number[]) {
  return values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
}

/** Walks through a build at both sizes, and prints the median of each step. */
async function measure(url: string, show: (samples: Sample[]) => Record<string, number>) {
  for (const size of SIZES) {
    const steps = new Map<string, Sample[]>();
    for (let run = 0; run < RUNS; run++) {
      const page = await openPage(size);
      await walk(page, url, (name, sample) => {
        steps.set(name, [...(steps.get(name) ?? []), sample]);
      });
      await page.context().close();
    }
    console.log(`${size.width} px`);
    console.table(Object.fromEntries([...steps].map(([name, all]) => [name, show(all)])));
  }
}

/** Elements in the page, once it is loaded. The same in every run, so once is enough. */
async function countElements(url: string) {
  const counts: Record<string, number> = {};
  for (const size of SIZES)
    for (const [name, path, ready] of [
      ['results', RESULTS, resultsReady],
      [
        'desk, all problems',
        '/desk',
        (page: Page) => page.getByRole('list', { name: /^Problems/ }).waitFor(),
      ],
    ] as const) {
      const page = await openPage(size);
      await page.goto(url + path);
      await ready(page);
      await page.waitForTimeout(500);
      counts[`${name}, ${size.width} px`] = await page.locator('*').count();
      await page.context().close();
    }
  return counts;
}

const render = (all: Sample[]) => ({
  commits: median(all.map((s) => s.commits)),
  'total ms': Number(median(all.map((s) => s.total)).toFixed(1)),
  'longest ms': Number(median(all.map((s) => s.longest)).toFixed(1)),
});

const plain = await serve('plain', [], false);
const profiled = await serve('profiled', profiler, true);
const everyRow = await serve('all-rows', [...profiler, ...allRows], true);

console.log(`CPU ${CPU_SLOWDOWN}x slower, median of ${RUNS} runs, Chromium ${browser.version()}`);
console.log('\nInteractions: slowest event, input to next paint, ms');
await measure(plain.url, (all) => ({ ms: median(all.map((s) => s.event)) }));
console.log('\nReact rendering');
await measure(profiled.url, render);
console.log('\nReact rendering with every row in the page');
await measure(everyRow.url, render);
console.log('\nElements in the page');
const virtual = await countElements(plain.url);
const all = await countElements(everyRow.url);
console.table(
  Object.fromEntries(
    Object.entries(virtual).map(([name, count]) => [
      name,
      { virtual: count, 'every row': all[name] },
    ]),
  ),
);

await browser.close();
for (const server of [plain, profiled, everyRow]) server.close();
