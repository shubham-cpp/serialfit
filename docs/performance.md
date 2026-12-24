# Performance

Every number here was measured on 2026-12-23 on one laptop: AMD Ryzen 7 7840HS (16 threads), 14 GiB RAM, Linux 7.3.9, Node 24.22.3. The app was the production build served on localhost (`pnpm start` for the page loads, the same API and files from `scripts/perf` for the rest), so real network distance and a CDN are not in these numbers. They are lab results: there is no data from real users.

## Page load

Lighthouse 13.7.0, mobile, three runs per page, the median. The network and CPU were really slowed while the page loaded (`--throttling-method=devtools`): 150 ms round trip, 1.6 Mbit/s, CPU 4x slower.

| Page                                            | Performance | Accessibility | LCP    | CLS   | TBT   | Transferred |
| ----------------------------------------------- | ----------- | ------------- | ------ | ----- | ----- | ----------- |
| `/`                                             | 97          | 100           | 2.15 s | 0.001 | 0 ms  | 177 kB      |
| `/?model=bv-varde25&serial=31000` (274 answers) | 97          | 100           | 2.16 s | 0.003 | 45 ms | 210 kB      |
| `/parts/pt00002?model=bv-varde25&serial=31000`  | 92          | 100           | 2.91 s | 0.002 | 0 ms  | 191 kB      |
| `/desk`                                         | 97          | 100           | 2.14 s | 0     | 0 ms  | 218 kB      |
| `/desk?issue=gap.bv-varde25.fk001.30000-31999`  | 92          | 100           | 3.00 s | 0.012 | 0 ms  | 220 kB      |
| Target                                          | 90          | 100           |        | 0.1   |       |             |

Best Practices and SEO were 100 on all five.

- **Lighthouse's default mode looks better than this.** It loads the page at full speed and then calculates the slow case. An earlier build got 100 on the first four pages that way, with an LCP of about 0.75 s, which is too good to be true for a page that needs its JavaScript first. So the table uses the slower, applied mode.
- **The part page and a link to one problem are the closest to the limit.** Their largest text comes from the API, after the main JavaScript. Their LCP is above the 2.5 s that counts as good.
- **The font is not preloaded.** It is 30 kB. With a preload it competed with the main script, and in an earlier build these two pages fell to 89. Now the text shows first in Arial, set to the same width, and changes when the font arrives.

### With Sentry on

The table is for a build without a DSN. Sentry loads once the browser is idle, so the pages that are closest to the limit do not get slower. The same method, measured before the redesign that added the font:

| Page                                           | DSN | Performance | LCP    | CLS | TBT   | Transferred |
| ---------------------------------------------- | --- | ----------- | ------ | --- | ----- | ----------- |
| `/parts/pt00002?model=bv-varde25&serial=31000` | No  | 91          | 3.02 s | 0   | 0 ms  | 185 kB      |
| `/parts/pt00002?model=bv-varde25&serial=31000` | Yes | 91          | 3.04 s | 0   | 1 ms  | 218 kB      |
| `/desk?issue=gap.bv-varde25.fk001.30000-31999` | No  | 91          | 3.15 s | 0   | 47 ms | 218 kB      |
| `/desk?issue=gap.bv-varde25.fk001.30000-31999` | Yes | 91          | 3.16 s | 0   | 48 ms | 251 kB      |

### Next step for the part page (not built)

The page's own chunk and its API request start only once the main script runs. In a one-off test on an earlier build, preload hints for both were added to the HTML by a local proxy. The part page went from 91 and 3.04 s to 95 and 2.43 s (same method, median of three runs). The proxy is not in the repo, so `pnpm perf:pages` does not repeat this one.

It is not built because the hints depend on the address. The static `index.html` would need a small function in front of it, or an inline script that the CSP allows. Rendering on the server would remove the wait as well: see [the Next.js design](next-ssr-ssg.md).

### What was fixed

- **A heading was drawn twice.** The desk and the results each had a loading frame with the page's heading in it. When their chunk arrived, React threw that frame away and drew the same heading again, and the browser took the new one for the largest paint. The heading now stays in the main bundle and only what is below it waits (`routes/desk.tsx`, `features/fit-check/results.tsx`): the desk went from 91 to 97, the results from 92 to 97.
- **The main bundle lost 29 kB.** Most of it is the answers of the Fit check, which are a chunk of their own now, and the class merger (see [shadcn/ui, and where we differ](#shadcnui-and-where-we-differ)).

- **The desk** scored 88, with an LCP of 3.16 s. Its heading and intro were in the desk's own chunk, so the page stayed empty until that had loaded. They are now in the main bundle and show while the desk loads: 96, and 2.27 s.
- **A link to one problem** scored 81, with an LCP of 3.77 s and a CLS of 0.146. Its two API requests waited for the desk's chunk, and the page jumped when the problem came in. The route now starts the requests at once, and the loading frame is as high as the screen: 91, 3.15 s and 0.

## JavaScript size

`pnpm size`, gzip. CI fails above the budget. It builds without a DSN, so it does not check the Sentry row. A page's own part does not count what the first page has loaded already.

| Part              | Size      | Budget | Loaded                                 |
| ----------------- | --------- | ------ | -------------------------------------- |
| Initial JS        | 128.21 kB | 130 kB | Always                                 |
| Desk              | 36.08 kB  | 37 kB  | On the desk                            |
| Part page         | 8.27 kB   | 12 kB  | On a part page                         |
| Fit check results | 18.89 kB  | 20 kB  | With a machine and a serial            |
| Filter sheet      | 20.43 kB  | 22 kB  | When it first opens, on a small screen |
| Reset dialog      | 20.34 kB  | 23 kB  | When it first opens                    |
| Sentry            | 31.06 kB  | 35 kB  | Only in a build with `VITE_SENTRY_DSN` |

React and React DOM alone are 68 kB of the initial JS; most of the rest is the router, Query and Zod. A first load under 80 kB would need another library in place of React. We keep React 19.

The stylesheet is 10.0 kB gzip, and the font 30 kB. Vite's build log shows about 2 kB more for the initial JS.

### shadcn/ui, and where we differ

The components are shadcn/ui on Base UI. Each piece was added to the same build on its own, to see what it costs the first load (gzip):

| Piece                                | First load | In the app |
| ------------------------------------ | ---------- | ---------- |
| Dialog and sheet from Base UI, lazy  | 0          | Yes        |
| `cva` for the variants               | +0.3 kB    | Yes        |
| `Button` from Base UI                | +3.3 kB    | No         |
| shadcn's `cn`, which merges classes  | +10.6 kB   | No         |
| The same `cn`, compiled by `cn/vite` | +8.2 kB    | No         |

- **Base UI does the hard part.** It holds the focus, hides the page behind, and closes on Escape. We tried the browser's own `<dialog>`: about 20 kB less when a dialog first opens and nothing less in the first load, but it needed our own code for a second Escape in Chrome and for a press outside, and a fake `<dialog>` in the unit tests.
- **`cn` only joins.** Merging lets a caller override any class of a component. We do that in about ten places, and `!` does it there for nothing.
- **`Button` is a plain `<button>`.** Base UI's adds a button that is not a `<button>`, and focus while disabled. We use neither.
- **The dialogs wait for the first press.** On a slow connection the first one opens late, by the time that 20 kB takes.

## Interactions

How long the slowest event of each action took, from the input to the next paint (Event Timing API). This is a stand-in for INP, which needs real users; up to 200 ms counts as good. Playwright, production build, CPU 4x slower, the median of five runs.

| Action                        | 1280 px | 390 px |
| ----------------------------- | ------- | ------ |
| Filter 274 results by Unknown | 64 ms   | 48 ms  |
| Remove that filter            | 48 ms   | 40 ms  |
| Type "brake" in the search    | 16 ms   | 16 ms  |
| Desk: pick a fix and stage it | 40 ms   | 40 ms  |
| Desk: select all 8 gaps       | 16 ms   |        |
| Desk: undo                    | 32 ms   |        |

The browser rounds these to 8 ms and does not report events under 16 ms.

## React rendering

React Profiler around the whole app, in a production build with React's profiling version. 1280 px, CPU 4x slower, the median of five runs. "Longest" is the longest single commit.

| Action                           | Commits | Total    | Longest |
| -------------------------------- | ------- | -------- | ------- |
| Results: first load, 274 answers | 8       | 90.4 ms  | 36.7 ms |
| Results: filter by Unknown       | 8       | 25.9 ms  | 11.2 ms |
| Results: remove that filter      | 5       | 15.3 ms  | 10.1 ms |
| Results: type "brake"            | 11      | 19.0 ms  | 7.2 ms  |
| Results: scroll 3000 px          | 28      | 105.7 ms | 9.1 ms  |
| Desk: open with a problem        | 4       | 39.4 ms  | 28.8 ms |
| Desk: pick a fix and stage it    | 5       | 27.7 ms  | 9.2 ms  |
| Desk: select all 8 gaps          | 1       | 4.4 ms   | 4.4 ms  |
| Desk: undo                       | 3       | 11.7 ms  | 4.5 ms  |

At 390 px every longest commit was within about 3 ms of these. `pnpm perf` prints both widths.

While scrolling, the longest commit of a run was about 9 ms (median), and one frame at 60 Hz is 16.7 ms, even on the slowed CPU. So there is no `memo`, `useMemo` or `useCallback` in the results list or the desk: nothing measured here asks for it.

### React Compiler: not used

It works with this app: Vite's React plugin runs it with `react({ compiler: true })` and the package `oxc-transform-react`. We measured the same code with and without it (CPU 4x slower, 1280 px, median of three runs):

| Action                               | Without | With  |
| ------------------------------------ | ------- | ----- |
| Filter 274 results by Unknown        | 64 ms   | 48 ms |
| Remove that filter                   | 48 ms   | 48 ms |
| Type "brake" in the search           | 16 ms   | 16 ms |
| Desk: tick one of 24 problems        | 24 ms   | 32 ms |
| Desk: open a problem                 | 32 ms   | 48 ms |
| Desk: tick one of about 600 problems | 64 ms   | 32 ms |
| Desk: open one of about 600 problems | 72 ms   | 56 ms |

Nothing here is slow enough to need it: 200 ms counts as good. It adds about 4.5 kB gzip to the first load, and 2 to 6 kB to each other page. Its lint rules are on, so the code stays ready for it. To turn it on, add the package and set that option in `vite.config.ts`.

## The virtual list

The results draw only the rows near the screen. The same build was measured again with every row in the page. Elements in the whole page, once loaded:

| Page                          | Virtual | Every row |
| ----------------------------- | ------- | --------- |
| Results, 274 answers, 1280 px | 558     | 4230      |
| Results, 274 answers, 390 px  | 547     | 4083      |

The longest single commit at 1280 px, measured as above:

| Action                  | Virtual | Every row |
| ----------------------- | ------- | --------- |
| First load, 274 answers | 36.7 ms | 84.7 ms   |
| Filter by Unknown       | 11.2 ms | 43.9 ms   |
| Remove that filter      | 10.1 ms | 56.0 ms   |
| Scroll 3000 px          | 9.1 ms  | 35.4 ms   |

The queue of the desk is not virtual. It has 24 problems in the demo data. Marking a duplicate as two machines can open hundreds more, and the browser then skips the layout of rows off screen (`content-visibility: auto`): see the rows with about 600 problems above. In return, Find in page and a screen reader see the whole queue.

## Measure it again

Close other programs first. The scripts are in `scripts/perf`, and run Chromium through Playwright.

- `pnpm build && pnpm size` for the sizes. The Sentry row needs a build with `VITE_SENTRY_DSN`; any address in the form of a DSN will do.
- `pnpm build && pnpm perf:pages` for the page load table. It takes about five minutes. pnpm downloads Lighthouse for the run. Add names to measure some pages only: `pnpm perf:pages desk problem`. For the rows with Sentry, set `VITE_SENTRY_DSN` for both commands. It stops when its port is taken; `PORT` picks another.
- `pnpm perf` for the interactions, React rendering and the virtual list. It makes its own builds in `.tmp/perf`, and takes about four minutes. A step without a click or a key shows 0 under interactions.
