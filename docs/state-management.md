# State management

Each piece of state has one owner. Nothing is copied from one owner to another.

| Owner          | Holds                                                         | Why there                                                           |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| URL            | Machine, serial, filters, the desk's kind filter, open issue  | A link or Back restores the same view. Zod checks it in each route. |
| TanStack Query | Everything the server says: answers, queue, issues, previews  | Caching, abort, retry, and one place to invalidate after a save.    |
| Redux Toolkit  | The desk's unsaved session: staged fixes, undo history, ticks | It outlives the desk page, and code outside React changes it too.   |
| Local state    | A half-typed serial, a picked radio button, an open dialog    | Nobody else needs it, and it may go when the component does.        |

## The desk session

Only `Desk` reads the store, so sharing state between components is not why it is Redux. The session outlives the route, and three things outside the component tree write to it: a save that ends after the steward left, another tab, and the reset dialog. `useReducer` would die with the page. Each change is also a plain action, so undo and storage are tested without React. It costs about 10 kB gzip, in the desk chunk only.

- `deskStore()` (`src/features/desk/store.ts`) makes one store per page load, on the first visit to `/desk`, inside that lazy route. No other page loads Redux. The store outlives the visit, so a save that ends after the steward left still takes its fixes out of the session.
- Tabs share one session. Each tab listens for `storage` events and takes over what another one stored, without writing it back. A reset removes the entry, and a removed entry empties every tab, the message of its last save included. An equal staged list keeps its array, so a tick in one tab does not move the focus or check the preview in the other. The queue is asked for again each time the steward comes back to a tab, because another one may have saved. Stored text that a tab cannot read (another version of the data) is left alone until that tab changes something.
- The slice (`session.ts`) names issues by id. What an issue says comes from the Query cache, and so does the wording of a staged fix ("Extend SF-BRK-00003 back to BFB-30000"): the desk reads the details of each staged issue, which staging has loaded already.
- Undo keeps whole staged lists, 50 at most. A bulk fix is one step. Ticks are not steps. A save clears the history, because undoing a saved fix would only stage it again.
- Every change is written to localStorage (`src/lib/desk-storage.ts`) with `DATASET_VERSION`. Fixes name generated rows, so drafts made against another version are ignored. What is read back is checked with Zod like any other input, its length included: at most 1,000 ticks, where the longest queue has 582 problems.
- Saved and staged fixes together are at most `MAX_FIXES` (30), the size of a full sandbox. `fixTotal` in the queue's answer says how many are saved. A list that would be too long is turned down as a whole, before the server has to.

## Preview and save

- A preview (`use-preview.ts`) starts when the staged list has been still for 250 ms. A newer list aborts the one before. The last result stays on screen, dimmed, until the next one is in. None starts while a save or a reset runs: the browser can have the new cookie before the page has the answer, and the preview would then ask about fixes that are saved already.
- A save (`use-save-fixes.tsx`) takes its issues out of the cached queue at once, and puts them back if it fails. The staged fixes leave the session only when the server has said yes. If it says no, the error stays until the next save, also when the staged list has changed since.
- Save and reset spread `SANDBOX_WRITE` into their mutations. Its scope runs them one at a time, because two writes in flight would start from the same cookie.
- After a save or a reset, `refreshSandbox` marks models, fit answers, parts, the queue and issues as stale. The issues that were just fixed are not asked for again: they are gone, so the answer would be a 404. Their details stay in the cache, marked as old, because the next rule needs them.
- An open problem counts as fixed when a queue newer than its details no longer has it. So the desk says so after a save in another tab too, and after one that ended while the steward was on another page.
- A 409 names the rejected fix by its position. The desk looks it up in the list that was sent, so the mark stays on the right fix when others change. It goes away when that fix is changed or removed.

## Why TanStack Query and not RTK Query

The desk uses Redux Toolkit, which has a data layer of its own, RTK Query. Both cache by request, share one request between components, refetch and support optimistic updates.

| Question              | TanStack Query                                                       | RTK Query                                                                      |
| --------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Where the cache is    | A `QueryClient` of its own                                           | A slice of the Redux store, with a middleware                                  |
| How a call is made    | Query options, used where they are needed                            | Endpoints in one `createApi`, which makes the hooks                            |
| What a save refetches | Keys: `invalidateQueries({ queryKey: ['fit'] })`                     | Tags: an endpoint says what it provides and what it invalidates                |
| Optimistic update     | `onMutate` changes the cache, `onError` puts it back                 | `onQueryStarted` with `updateQueryData`, and `undo()` on the patch             |
| Fits best when        | Server data is most of the state, and pages differ in what they load | The app has a Redux store everywhere, and one place should list every endpoint |

TanStack Query fits here for three reasons:

- **Redux loads only on the desk.** RTK Query keeps its cache in the store, so every page would need Redux, also the ones with no client state to share.
- **The router works with it.** The part page's loader fills the Query cache before the page draws, and a search that is typed further aborts the request before it.
- **It keeps the two kinds of state apart.** Server data is in Query and unsaved intent is in Redux, so no one can copy one into the other by habit.

RTK Query would be the better choice in an app where every page already uses the Redux store, or where a team wants endpoints generated from an OpenAPI file.
