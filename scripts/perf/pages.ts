/**
 * Lighthouse on the production build, for the page load table in docs/performance.md.
 * `pnpm build` first, close other programs, then `pnpm perf:pages`. To measure some pages only,
 * name them: `pnpm perf:pages desk problem`. The full reports are in .tmp/perf/lighthouse.
 *
 * Lighthouse is not a dependency: pnpm downloads this version for the run.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { withServer } from '../serve-build.ts';

const VERSION = '13.7.0';
const RUNS = 3;
const PORT = process.env.PORT ?? '4180';
const PAGES = new Map([
  ['start', '/'],
  ['results', '/?model=bv-varde25&serial=31000'],
  ['part', '/parts/pt00002?model=bv-varde25&serial=31000'],
  ['desk', '/desk'],
  ['problem', '/desk?issue=gap.bv-varde25.fk001.30000-31999'],
]);
const OUT = '.tmp/perf/lighthouse';

type Report = {
  categories: Record<string, { score: number }>;
  audits: Record<string, { numericValue?: number }>;
};

const names = process.argv.slice(2);
for (const name of names) if (!PAGES.has(name)) throw new Error(`No page is called "${name}".`);

function run(command: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { CHROME_PATH: chromium.executablePath(), ...process.env },
    });
    child.once('error', reject);
    child.once('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} stopped with ${String(code)}`));
    });
  });
}

function median(values: number[]) {
  return values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
}

mkdirSync(OUT, { recursive: true });
await withServer(PORT, async (url) => {
  const table: Record<string, Record<string, number>> = {};
  for (const [name, path] of PAGES) {
    if (names.length > 0 && !names.includes(name)) continue;
    const reports: Report[] = [];
    for (let i = 0; i < RUNS; i++) {
      const file = `${OUT}/${name}-${i}.json`;
      await run('pnpm', [
        'dlx',
        `lighthouse@${VERSION}`,
        url + path,
        '--quiet',
        // Really slow the network and the CPU. The default only calculates it, and looks better.
        '--throttling-method=devtools',
        '--output=json',
        `--output-path=${file}`,
        '--chrome-flags=--headless=new --no-first-run',
      ]);
      reports.push(JSON.parse(readFileSync(file, 'utf8')) as Report);
    }
    const score = (id: string) =>
      Math.round(median(reports.map((r) => r.categories[id]?.score ?? 0)) * 100);
    const value = (id: string) =>
      median(reports.map((r) => r.audits[id]?.numericValue ?? Number.NaN));
    table[name] = {
      performance: score('performance'),
      accessibility: score('accessibility'),
      'best practices': score('best-practices'),
      seo: score('seo'),
      'LCP s': Number((value('largest-contentful-paint') / 1000).toFixed(2)),
      CLS: Number(value('cumulative-layout-shift').toFixed(3)),
      'TBT ms': Math.round(value('total-blocking-time')),
      kB: Math.round(value('total-byte-weight') / 1000),
    };
    console.log(name, 'done');
  }
  console.table(table);
});
