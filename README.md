# SerialFit

Serial-aware parts fitment, with a desk for fixing the data behind it: does this part fit my machine, at this serial number, and if nobody can tell, what has to be fixed?

**[Open the live demo](https://serialfit.vercel.app/)**

![Part SF-BRK-00002 is Unknown on Brannvik Varde 25 at BFB-31000. A timeline of three brake pads shows a striped gap from BFB-30000 to BFB-31999, with the serial marked inside it. The table below it lists the same ranges.](docs/screenshots/part-page.png)

> Independent portfolio demo. All makers, models, parts and data are invented. Not affiliated with any equipment maker or parts seller.

## The problem

Makers change parts partway through a production run, so a model name alone cannot say what fits. The answer depends on the serial number, and on records that are often wrong: ranges with gaps, two parts for one place, replacements that lead nowhere, one machine entered twice.

- **The Fit check** gives every part, in every place it is used, an answer: Fits, Replaced, No fit or **Unknown**, and says why. Unknown is a real answer, never a guess.
- **The Fitment desk** lists the data problems that cause the Unknown answers. Staff stage fixes, see what will change, and save.

## The demo, in 3 minutes

[Run it](#run-it) and open <http://127.0.0.1:3000>.

1. **Ask.** On the Fit check, choose "Try an example": Brannvik Varde 25, serial `BFB-31000`. It has 274 answers covering 232 parts (a part used on both sides counts twice), and 6 are Unknown. Press **Unknown** to see them.
2. **See why.** Open `SF-BRK-00002`. The timeline shows that no brake pad is recorded for BFB-30000 to BFB-31999.
3. **Change the serial.** Go back and check `29000`: nothing is Unknown. The browser's Back button brings 31000 and its filters back.
4. **Fix it.** Follow "Staff: open this problem in the fitment desk" and press **Gaps** (on a phone, press "All problems" first). The first three belong to this machine. The records alone cannot say which part is right, so suppose the maker's parts book shows that the later parts start at BFB-30000. Tick the three, choose "The later part already fits" and stage. Undo, redo, reload: the staged fixes are still there.
5. **Save.** The desk says "6 answers changed for Brannvik Varde 25 at BFB-31000." Follow "See Brannvik Varde 25 at BFB-31000" under Staged fixes: 3 of the 6 now fit, 3 do not, and 0 are Unknown.

"Reset demo data" in the header starts again.

![The Fitment desk: the queue of 8 gaps, the open problem with its timeline and fixes, and three staged fixes that will change 6 answers.](docs/screenshots/desk.png)

After saving, nothing is Unknown at BFB-31000:

![The Fit check after saving: 187 fit, 10 are replaced, 77 do not fit and 0 are Unknown. The later brake pads and brake disc now fit from BFB-30000.](docs/screenshots/fit-check-saved.png)

<details>
<summary>Before saving, and on a phone</summary>

![The Fit check before saving: 184 fit, 10 are replaced, 74 do not fit and 6 are Unknown. The table starts with the four Unknown brake pads, each with the reason.](docs/screenshots/fit-check.png)

<img src="docs/screenshots/fit-check-phone.png" width="300" alt="The Fit check on a phone, with the four status counts and the parts as a list of cards."> <img src="docs/screenshots/desk-phone.png" width="300" alt="The Fitment desk on a phone, with the queue of gaps above the staged fixes.">

</details>

## Decisions

- **Each piece of state has one owner.** TanStack Query and Redux are both here because they hold different things: Query caches what the server says, and Redux holds the desk's unsaved fixes and undo history, which outlive the page and which other tabs change too. Redux loads only on the desk. [State table](#state), [why not RTK Query](docs/state-management.md#why-tanstack-query-and-not-rtk-query)
- **The rules are a pure core.** Fit answers, problem detection and fixes are plain TypeScript with no React, browser or network. The tests check that the detector finds exactly the 24 planted problems. [Domain](docs/domain.md)
- **Every visitor has a private copy.** Saved fixes live in an HttpOnly cookie, and the server replays them over shared base data. No database, but at most 30 fixes, in one browser. A real product would use a database with an audit trail. [API](docs/api.md)
- **Only the rows near the screen are drawn.** 274 results take 558 page elements instead of 4,230. [The virtual list](docs/performance.md#the-virtual-list)
- **Size has a budget.** CI fails when a page's JavaScript grows past it. [Size budgets](docs/performance.md#javascript-size)

## State

| Owner          | Owns                                                              |
| -------------- | ----------------------------------------------------------------- |
| URL            | Machine, serial, filters and the open problem: what a link shares |
| TanStack Query | Server data: answers, problems, previews                          |
| Redux Toolkit  | The desk's unsaved session: staged fixes, undo history, ticks     |
| Local state    | Short-lived UI: a half-typed serial, an open dialog               |

Nothing is copied from one owner to another. [State management](docs/state-management.md)

## Measured

On 2026-12-23, on one laptop, from localhost. These are lab numbers. The method is in [Performance](docs/performance.md).

| What                                             | Result         | Target |
| ------------------------------------------------ | -------------- | ------ |
| Lighthouse performance, slowed phone, 5 pages    | 92 to 97       | 90     |
| Lighthouse accessibility, the same pages         | 100            | 100    |
| Largest Contentful Paint, the same pages         | 2.14 to 2.99 s |        |
| First JavaScript, gzip                           | 128.06 kB      | 130 kB |
| JavaScript the desk adds, gzip                   | 36.08 kB       | 37 kB  |
| Filter 274 results, CPU 4x slower, to next paint | 64 ms          |        |

CI enforces the two sizes. The Lighthouse targets are checked by hand.

## Tests

On 2026-12-23:

| Kind                                        | Count                                                     |
| ------------------------------------------- | --------------------------------------------------------- |
| Jest and React Testing Library              | 504 tests, 98.9% of lines covered                         |
| Playwright, desktop and phone               | 113 passed, 7 skipped because they apply to one size only |
| Storybook stories, each opened in a browser | 105, each in light and dark                               |

axe runs in all three, and a violation of any severity fails the build. The target is WCAG 2.2 AA; what was checked and what was not is in [Accessibility](docs/accessibility.md).

## Stack

- **App:** React 19, TypeScript, TanStack Router, Query and Virtual, Redux Toolkit, shadcn/ui on Base UI, Tailwind CSS 4, Zod, Vite 8
- **Design:** light and dark from one set of tokens, with Instrument Sans (SIL Open Font License) served by the app. [Design system](docs/design-system.md)
- **API:** Express 5 on Node 24, as one Vercel Function or a local server
- **Quality:** Jest, Testing Library, Playwright, axe, Storybook, Oxlint, Oxfmt, size-limit, GitHub Actions and a GitLab CI mirror
- **Optional:** Sentry, only in a build with `VITE_SENTRY_DSN`

Why Vite, and why Babel in the tests: [Build tools](docs/build-tools.md). The same app in Next.js, as a design that is not built: [Next.js](docs/next-ssr-ssg.md).

## Run it

With Node 24 and pnpm 12.10.1:

```sh
corepack enable    # gives you the pnpm version this repository pins
pnpm install
pnpm build && pnpm start
```

Without Corepack, `npm install -g pnpm@12.10.1` does the same.

Or with Docker:

```sh
docker build -t serialfit .
docker run --rm -p 3000:3000 serialfit
```

Optional: with [Nix](https://nixos.org/download/) and [direnv](https://direnv.net/), `direnv allow` brings the same Node and pnpm, and the Chromium that the browser tests and screenshots use.

| Script                                     | Does                                     |
| ------------------------------------------ | ---------------------------------------- |
| `pnpm dev`                                 | App and API with hot reload              |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Static checks, and Jest with coverage    |
| `pnpm e2e`                                 | Builds the app and tests it in a browser |
| `pnpm storybook`                           | The components on their own              |
| `pnpm build && pnpm size`                  | Checks the size budgets                  |
| `pnpm build && pnpm screenshots`           | Takes the pictures on this page again    |

No setting is required. `PORT` picks another port than 3000, as in `PORT=3001 pnpm start`. `.env.example` also has a delay for API answers, to see the loading states. To put it online, see [Deploy](docs/deploy.md).

## Layout

```
src/core/        the rules: data, fit answers, problems, fixes
src/features/    the Fit check, the part page, the desk
src/components/  shared components
src/api-client/  typed requests and query options
src/routes/      pages
server/, api/    the Express app, and its Vercel entry
e2e/, scripts/   browser tests, measurements, screenshots
```

## Known limits

- No screen reader was used, and only Chromium was tested.
- The part page and a link to one problem reach their largest text after 3.0 to 3.2 s on the slowed phone. Above 2.5 s does not count as good.
- A fix does not record its source or who approved it. A real desk would need both.
- There is no login, and the API has no rate limit of its own.
- A look-up request gets a reference number, but is not stored.

## Licence

[MITNC-1.0](LICENSE): the MIT terms, with an added clause that gives no rights to Anthropic (the maker of Claude) or its affiliates. Everyone else may use, change and share the code, if they keep the licence text and that clause.
