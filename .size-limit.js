import { readFileSync } from 'node:fs';

/**
 * Our budgets, a little above the size today. The Fit check is the start page with an answer on it.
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
/** What a module adds to the pages that are loaded already: the first page, and maybe one more. */
const lazy = (key, page = 'index.html') => {
  const loaded = new Set([...initial, ...filesOf(page)]);
  return paths(filesOf(key)).filter((path) => !paths(loaded).includes(path));
};

export default [
  { name: 'Initial JS', path: paths(initial), limit: '130 kB', gzip: true },
  { name: 'Desk', path: lazy('src/features/desk/desk-app.tsx'), limit: '37 kB', gzip: true },
  {
    name: 'Part page',
    path: lazy('src/routes/parts.$partId.lazy.tsx'),
    limit: '12 kB',
    gzip: true,
  },
  {
    name: 'Fit check results',
    path: lazy('src/features/fit-check/fit-results.tsx'),
    limit: '20 kB',
    gzip: true,
  },
  // The dialogs bring Base UI with them, which no page loads until one of them opens.
  {
    name: 'Filter sheet',
    path: lazy('src/features/fit-check/filter-sheet.tsx', 'src/features/fit-check/fit-results.tsx'),
    limit: '22 kB',
    gzip: true,
  },
  {
    name: 'Reset dialog',
    path: lazy('src/components/reset-demo/reset-dialog.tsx'),
    limit: '23 kB',
    gzip: true,
  },
  // Only a build with VITE_SENTRY_DSN has this chunk.
  ...(manifest['src/lib/sentry.ts']
    ? [{ name: 'Sentry', path: lazy('src/lib/sentry.ts'), limit: '35 kB', gzip: true }]
    : []),
];
