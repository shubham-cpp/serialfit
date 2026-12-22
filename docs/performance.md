# Performance

Every number here was measured on 2026-12-22 on one laptop: AMD Ryzen 7 7840HS (16 threads), 14 GiB RAM, Linux 7.3.9, Node 24.22.3. The app was the production build served on localhost (`pnpm start` for the page loads, the same API and files from `scripts/perf` for the rest), so real network distance and a CDN are not in these numbers. They are lab results: there is no data from real users.

## Page load

Lighthouse 13.7.0, mobile, three runs per page, the median. The network and CPU were really slowed while the page loaded (`--throttling-method=devtools`): 150 ms round trip, 1.6 Mbit/s, CPU 4x slower.

| Page                                            | Performance | Accessibility | LCP    | CLS   | TBT    | Transferred |
| ----------------------------------------------- | ----------- | ------------- | ------ | ----- | ------ | ----------- |
| `/`                                             | 95          | 100           | 2.41 s | 0.001 | 0 ms   | 208 kB      |
| `/?model=bv-varde25&serial=31000` (274 answers) | 94          | 100           | 2.40 s | 0.003 | 83 ms  | 217 kB      |
| `/parts/pt00002?model=bv-varde25&serial=31000`  | 91          | 100           | 3.06 s | 0.002 | 0 ms   | 221 kB      |
| `/desk`                                         | 95          | 100           | 2.38 s | 0     | 107 ms | 253 kB      |
| `/desk?issue=gap.bv-varde25.fk001.30000-31999`  | 90          | 100           | 3.17 s | 0.012 | 46 ms  | 254 kB      |
| Target                                          | 90          | 100           |        | 0.1   |        |             |

Best Practices and SEO were 100 on all five.

- **Lighthouse's default mode looks better than this.** It loads the page at full speed and then calculates the slow case. That gave 100 on the first four pages and an LCP of about 0.75 s, which is too good to be true for a page that needs its JavaScript first. So the table uses the slower, applied mode.
- **The part page and a link to one problem are the closest to the limit.** Their largest text comes from the API, after the main JavaScript. Their LCP is above the 2.5 s that counts as good, and 90 and 91 leave no room.
- **The font is not preloaded.** It is 30 kB. With a preload it competed with the main script, and these two pages fell to 89. Now the text shows first in Arial, set to the same width, and changes when the font arrives.

### With Sentry on

The table is for a build without a DSN. Sentry loads once the browser is idle, so the pages that are closest to the limit do not get slower. The same method, measured before the redesign that added the font:

| Page                                           | DSN | Performance | LCP    | CLS | TBT   | Transferred |
| ---------------------------------------------- | --- | ----------- | ------ | --- | ----- | ----------- |
| `/parts/pt00002?model=bv-varde25&serial=31000` | No  | 91          | 3.02 s | 0   | 0 ms  | 185 kB      |
| `/parts/pt00002?model=bv-varde25&serial=31000` | Yes | 91          | 3.04 s | 0   | 1 ms  | 218 kB      |
| `/desk?issue=gap.bv-varde25.fk001.30000-31999` | No  | 91          | 3.15 s | 0   | 47 ms | 218 kB      |
| `/desk?issue=gap.bv-varde25.fk001.30000-31999` | Yes | 91          | 3.16 s | 0   | 48 ms | 251 kB      |

### Next step for the part page (not built)

The page's own chunk and its API request start only once the main script runs. In a one-off test, preload hints for both were added to the HTML by a local proxy. The part page went from 91 and 3.04 s to 95 and 2.43 s (same method, median of three runs). The proxy is not in the repo, so `pnpm perf:pages` does not repeat this one.

It is not built because the hints depend on the address. The static `index.html` would need a small function in front of it, or an inline script that the CSP allows. Rendering on the server would remove the wait as well: see [the Next.js design](next-ssr-ssg.md).

### What was fixed

- **The desk** scored 88, with an LCP of 3.16 s. Its heading and intro were in the desk's own chunk, so the page stayed empty until that had loaded. They are now in the main bundle and show while the desk loads: 96, and 2.27 s.
- **A link to one problem** scored 81, with an LCP of 3.77 s and a CLS of 0.146. Its two API requests waited for the desk's chunk, and the page jumped when the problem came in. The route now starts the requests at once, and the loading frame is as high as the screen: 91, 3.15 s and 0.

## JavaScript size

`pnpm size`, gzip. CI fails above the budget. It builds without a DSN, so it does not check the Sentry row. A page's own part does not count what the first page has loaded already.

| Part         | Size      | Budget | Loaded                                 |
| ------------ | --------- | ------ | -------------------------------------- |
| Initial JS   | 157.32 kB | 180 kB | Always                                 |
| Desk         | 37.86 kB  | 90 kB  | On the desk                            |
| Part page    | 8.47 kB   | 12 kB  | On a part page                         |
| Filter sheet | 16.47 kB  | 20 kB  | When it opens, on small screens        |
| Reset dialog | 18.44 kB  | 20 kB  | When it opens                          |
| Sentry       | 31.06 kB  | 35 kB  | Only in a build with `VITE_SENTRY_DSN` |

The stylesheet is 12.0 kB gzip, and the font 30 kB. Vite's build log shows about 2 kB more for the initial JS.

## Interactions

How long the slowest event of each action took, from the input to the next paint (Event Timing API). This is a stand-in for INP, which needs real users; up to 200 ms counts as good. Playwright, production build, CPU 4x slower, the median of five runs.

| Action                        | 1280 px | 390 px |
| ----------------------------- | ------- | ------ |
| Filter 274 results by Unknown | 88 ms   | 72 ms  |
| Remove that filter            | 72 ms   | 56 ms  |
| Type "brake" in the search    | 24 ms   | 16 ms  |
| Desk: pick a fix and stage it | 64 ms   | 56 ms  |
| Desk: select all 8 gaps       | 40 ms   |        |
| Desk: undo                    | 40 ms   |        |

The browser rounds these to 8 ms and does not report events under 16 ms.

## React rendering

React Profiler around the whole app, in a production build with React's profiling version. 1280 px, CPU 4x slower, the median of five runs. "Longest" is the longest single commit.

| Action                           | Commits | Total    | Longest |
| -------------------------------- | ------- | -------- | ------- |
| Results: first load, 274 answers | 8       | 125.6 ms | 47.3 ms |
| Results: filter by Unknown       | 8       | 33.3 ms  | 14.7 ms |
| Results: remove that filter      | 5       | 21.0 ms  | 11.8 ms |
| Results: type "brake"            | 11      | 31.1 ms  | 10.1 ms |
| Results: scroll 3000 px          | 28      | 134.4 ms | 15.3 ms |
| Desk: open with a problem        | 9       | 76.3 ms  | 26.7 ms |
| Desk: pick a fix and stage it    | 5       | 42.2 ms  | 15.0 ms |
| Desk: select all 8 gaps          | 2       | 16.8 ms  | 14.7 ms |
| Desk: undo                       | 3       | 20.4 ms  | 10.1 ms |

At 390 px every longest commit was within about 3 ms of these. `pnpm perf` prints both widths.

While scrolling, the longest commit of a run was under 16 ms (median), and one frame at 60 Hz is 16.7 ms, even on the slowed CPU. So there is no `memo`, `useMemo` or `useCallback` in the results list or the desk: nothing measured here asks for it.

## Virtual lists

Both lists draw only the rows near the screen. The same build was measured again with every row in the page. Elements in the whole page, once loaded:

| Page                            | Virtual | Every row |
| ------------------------------- | ------- | --------- |
| Results, 274 answers, 1280 px   | 546     | 4218      |
| Results, 274 answers, 390 px    | 486     | 4022      |
| Desk, all problems, both widths | 362     | 509       |

The longest single commit on the results at 1280 px, measured as above:

| Action                  | Virtual | Every row |
| ----------------------- | ------- | --------- |
| First load, 274 answers | 47.3 ms | 100.7 ms  |
| Filter by Unknown       | 14.7 ms | 55.2 ms   |
| Remove that filter      | 11.8 ms | 65.5 ms   |
| Scroll 3000 px          | 15.3 ms | 47.7 ms   |

The results list needs it. The queue of the desk is short in the demo data, and gains almost nothing today. It is virtual because marking a duplicate as two machines can open hundreds of gaps.

## Measure it again

Close other programs first. The scripts are in `scripts/perf`, and run Chromium through Playwright.

- `pnpm build && pnpm size` for the sizes. The Sentry row needs a build with `VITE_SENTRY_DSN`; any address in the form of a DSN will do.
- `pnpm build && pnpm perf:pages` for the page load table. It takes about five minutes. pnpm downloads Lighthouse for the run. Add names to measure some pages only: `pnpm perf:pages desk problem`. For the rows with Sentry, set `VITE_SENTRY_DSN` for both commands. It stops when its port is taken; `PORT` picks another.
- `pnpm perf` for the interactions, React rendering and virtual lists. It makes its own builds in `.tmp/perf`, and takes about four minutes. A step without a click or a key shows 0 under interactions.
