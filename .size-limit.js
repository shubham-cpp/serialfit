import { readFileSync } from 'node:fs';

/**
 * Our budgets: initial JS at most 180 kB gzip, the lazy desk at most 90 kB gzip. The part
 * page and the two dialogs have our own limits, a little above their size today.
 *
 * The build manifest says which chunks a page or dialog loads, the ones it shares with others
 * included, so a budget stays right when chunks are split or renamed. What the first page has
 * loaded already is not counted again. Run after `pnpm build`.
 */
const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));

/** The files of a module's chunk and of everything it imports up front. */
function filesOf(key, seen = new Set()) {
  const chunk = manifest[key];
  if (!chunk) throw new Error(`${key} is not in the build manifest`);
  if (seen.has(chunk.file)) return seen;
  seen.add(chunk.file);
  for (const imported of chunk.imports ?? []) filesOf(imported, seen);
  return seen;
}

const initial = filesOf('index.html');
const paths = (files) => [...files].map((file) => `dist/${file}`);
const lazy = (key) => paths(filesOf(key)).filter((path) => !paths(initial).includes(path));

export default [
  { name: 'Initial JS', path: paths(initial), limit: '180 kB', gzip: true },
  { name: 'Desk', path: lazy('src/routes/desk.lazy.tsx'), limit: '90 kB', gzip: true },
  {
    name: 'Part page',
    path: lazy('src/routes/parts.$partId.lazy.tsx'),
    limit: '12 kB',
    gzip: true,
  },
  {
    name: 'Filter sheet',
    path: lazy('src/features/fit-check/filter-sheet.tsx'),
    limit: '20 kB',
    gzip: true,
  },
  {
    name: 'Reset dialog',
    path: lazy('src/components/reset-demo/reset-dialog.tsx'),
    limit: '20 kB',
    gzip: true,
  },
  // Only a build with VITE_SENTRY_DSN has this chunk.
  ...(manifest['src/lib/sentry.ts']
    ? [{ name: 'Sentry', path: lazy('src/lib/sentry.ts'), limit: '35 kB', gzip: true }]
    : []),
];
