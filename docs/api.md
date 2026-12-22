# API conventions

The API is one Express app (`server/app.ts`). The response types are in `src/api-client/types.ts`.

## Endpoints

| Method | Path                 | Query or body                                                 | Answer                                                          |
| ------ | -------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| GET    | `/api/healthz`       |                                                               | `status` and the version of the data                            |
| GET    | `/api/models`        |                                                               | Every machine, with its make and serial range                   |
| GET    | `/api/models/:id`    |                                                               | One machine                                                     |
| GET    | `/api/fit`           | `model`, `serial`, `status`, `category`, `q`, `sort`, `order` | Every part for that machine and serial, with its status and why |
| GET    | `/api/parts/:id`     | `model`, `serial`, `position`                                 | One part, its answer, its evidence and the serial timeline      |
| GET    | `/api/issues`        |                                                               | The desk's queue: every open data problem                       |
| GET    | `/api/issues/:id`    |                                                               | One problem, its evidence and the fixes to choose from          |
| POST   | `/api/fixes`         | `{ fixes }`                                                   | Saves fixes in the visitor's sandbox, and says what changed     |
| POST   | `/api/fixes/preview` | `{ fixes }`                                                   | The same answer, with nothing saved                             |
| DELETE | `/api/fixes`         |                                                               | Empties the sandbox                                             |
| POST   | `/api/lookups`       | The look-up form                                              | A reference number. The request is not stored                   |

`model` and `serial` are required where they are listed. The rest of the query is optional.

## Conventions

- **Field names.** Entity fields keep their core names (`serialFrom`, `positionName`). Every range in a response is a `Span` (`from`, `to`). A list's size is `total`, a count per kind is `counts`, and a sandbox's sizes are `fixTotal` and `issueTotal`. A value with no meaning is `null`, never left out.
- **Query strings and bodies.** Query parameters use the URL names (`model`, `serial`), the same as the routes' search params. JSON bodies use ids (`modelId`, `partId`, `issueId`), the same as the core types. An empty query value (`?status=`) means no filter.
- **Errors.** Every error is `{ error: { code, message, fields, fixIndex } }`. `message` is plain English and safe to show. A 400 `invalid` lists each failing field in `fields`; it is `null` when the request could not be read at all (e.g. `%zz` in a path). A 409 for a rejected fix gives its position in `fixIndex`. Only network errors, 5xx responses and bad responses are retried, once.
- **Issues.** `GET /api/issues` always returns the whole queue. The client keeps it in one cache entry (`['issues']`) and filters by kind with `issuesOfKind`, so an optimistic save patches one entry. `fixTotal` is how many fixes the visitor has saved, so the desk knows how many more fit.
- **Outcomes.** A save and a preview return `resolvedIssueIds` (issues that were open before the call, compared with the visitor's saved state; a gap that an earlier `distinct` opened can be one) and `createdIssueCount`. The created issues are only counted, because one `distinct` can open hundreds. Each sample carries `changed`, `appeared` and `disappeared`: a merge or a `distinct` can add or remove whole answers without changing one.
- **Requests from other sites.** A request other than GET or HEAD whose `Sec-Fetch-Site` header is present and not `same-origin` is a 403 `forbidden`. Requests without the header (curl) pass. Do not add a form or text body parser, or CORS headers: a write must need a JSON body.
- **Simulated latency.** `API_SIMULATED_LATENCY_MS` works in `pnpm dev` only. `pnpm start` and the Vercel Function never wait.
- **Fit list.** `items` holds one answer per position and part, with `key` as its id. `openPositions` counts required positions with no part at all; they are in `total` too. `counts` is taken after the text and category filters but before the status filter, so the status buttons keep their numbers when one is pressed. `duplicate` is one notice (`issueId`, `message`) when the machine is entered twice, or `null`. `evidence.loopTo` is the part a looping replacement chain returns to.
- **Part page.** `GET /api/parts/:id` also takes `position`, because a part can be used in several places. Without it, the position with the least certain answer wins: Unknown first, then Replaced, Fits and No fit (the first position when two are equal). A `position` that is well formed but is not one of the part's positions on this machine is ignored, as if it were absent; a malformed one is a 400 `invalid`. `answer.positionId` says which position answered. `source` is the older part whose serials a replacement takes over. `recorded` is the one part that is recorded for the serial when the asked part does not fit. `part.drawing` names a file in `public/drawings`, or is `null`.
- **Wording.** The server builds the sentences about the data (`evidence.why`, `outcome.message`, issue summaries), with prefixed serials such as BFB-31000. The desk words the steward's choices itself (`src/features/desk/choices.ts`).
- **Sandbox writes run one at a time.** The client must serialise save and reset: every such mutation spreads `SANDBOX_WRITE` and calls `refreshSandbox` when it settles (`src/api-client/queries.ts`). The sandbox is the cookie each request carries, so two writes in flight both start from the same saved list, and the cookie that arrives last wins without an error.
- **A repaired sandbox.** When saved fixes in the cookie no longer apply, the server keeps the ones that do, rewrites the cookie and sends `X-Sandbox: repaired`. The client can report it through `onSandboxRepaired`, but no page listens yet, so the visitor gets no notice.

## Logs and error reports

- **Server log.** One JSON line per request on stdout: `requestId`, `method`, `path`, `status`, `ms`. A 5xx adds a line with the error. The response carries the same id in `X-Request-Id`.
- **Sentry** is off until `VITE_SENTRY_DSN` is set when the app is built. Without it there is no Sentry code in the build.
- **When it loads.** In a chunk of its own, the first time the browser is idle and after 10 seconds at the latest (`requestIdleCallback`). Browsers without that call, such as Safari, load it after 3 seconds. An error that a boundary caught before then is sent once Sentry is there. An uncaught one from before then is not reported.
- **What is reported.** Errors that nothing caught, and errors that an error boundary caught. A failed request that breaks a page counts: no connection, a 5xx or a garbled answer. A 4xx does not, because it is an answer to the visitor, such as a mistyped serial in a part link. No traces, no replay.
- **What a report holds:**
  - the error's type, text and stack, and React's component stack
  - the address of the page and the site it came from
  - the user agent, language, calendar and time zone
  - the last clicks (the element's tag, classes and label), page changes and requests with their status
  - what was written to the console, the details of an API error included
  - the time, and the versions of React and the SDK
- **What it leaves out.** The query string of every address, so the visitor's machine, serial and search text. Ids in a path do stay: `/api/issues/gap.bv-varde25.fk001.30000-31999` names a machine and a serial range of the catalogue. Cookies, request bodies and typed text are not sent, and Sentry is told not to store the IP address (`src/lib/sentry.ts`, checked by its test on a real report). The SDK does not clean the text of an error or of the console, so never put user input in either.
- **The CSP needs the same DSN.** The page may only talk to its own site (`connect-src 'self'`), so the browser blocks the reports until Sentry's host is allowed. `pnpm start` adds it when `VITE_SENTRY_DSN` is set for the server too (`server/csp.ts`). The Docker image needs it once, as `--build-arg VITE_SENTRY_DSN=<dsn>`. On Vercel it is [a change in `vercel.json`](deploy.md#with-sentry).
