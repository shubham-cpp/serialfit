# How this would look in Next.js

**This is a design. None of it is built.** SerialFit is a single-page app: Vite builds static files, and the browser asks the API for the answers. This page says what would change with the Next.js App Router, and what would be gained.

## What each page would be

| Page                        | Today        | In the App Router                           | Why                                                         |
| --------------------------- | ------------ | ------------------------------------------- | ----------------------------------------------------------- |
| `/about`                    | Client       | Static, built once (SSG)                    | The same for everyone                                       |
| `/machines/[model]` (new)   | Not there    | Static, from `generateStaticParams` (SSG)   | 23 records, public and worth finding in a search engine     |
| `/` with machine and serial | Client       | On request (SSR), with the results streamed | Too many serials to build, and each visitor has saved fixes |
| `/parts/[partId]`           | Client, lazy | On request (SSR)                            | The answer depends on machine, serial and saved fixes       |
| `/desk`                     | Client, lazy | A static frame around a Client Component    | All interaction, and nothing for a search engine to find    |

## Static machine pages

`app/machines/[model]/page.tsx` would list a machine's serial range, positions and parts. `generateStaticParams` returns every model id, so the pages are HTML at build time. They would show the base data only: a visitor's saved fixes must never end up in a page that is cached for everyone.

With a real catalogue the pages would need to follow its changes: `revalidate` for a page that may be some minutes old, or `revalidateTag` from the import job.

## The Fit check, streamed

```tsx
// app/page.tsx: a sketch
export default async function FitCheckPage({ searchParams }: Props) {
  const search = parseFitSearch(await searchParams);
  return (
    <>
      <MachinePicker initial={search} />
      <Suspense key={JSON.stringify(search)} fallback={<ResultsSkeleton />}>
        <FitResults search={search} />
      </Suspense>
    </>
  );
}
```

- The heading and the form are sent at once. The results follow in the same response when they are ready.
- `FitResults` is a Server Component. It reads the sandbox cookie with `cookies()` and calls `resolveFit` from `src/core` directly, with no HTTP request to our own API. Reading the cookie also makes the page dynamic, which is right here.
- `parseFitSearch` and the core have no browser code, so both move as they are.
- The picker, the search box, the filters and the virtualized list stay Client Components.

## What would change in the state

| State               | Today                     | In Next.js                                                                                        |
| ------------------- | ------------------------- | ------------------------------------------------------------------------------------------------- |
| Machine and filters | TanStack Router, with Zod | `searchParams` on the server, `useRouter` in the client. The Zod schemas stay.                    |
| Server data         | TanStack Query            | Server Components for the first answer. Query stays for the desk, hydrated from the server.       |
| Desk session        | Redux and localStorage    | The same. The store must be made in the client: the server has no localStorage to read.           |
| Saves               | A mutation to the API     | The same, or a Server Action. It keeps the optimistic update, and must keep writes one at a time. |

## What it would bring, and cost

- **Gain:** the first view has its answers without waiting for JavaScript, and machine pages can be found by search engines and link previews.
- **Cost:** a server for every results page instead of static files, two kinds of component to keep apart, and care that no cache ever mixes visitors.
- **Not a gain here:** the desk. It is a tool that people keep open, and server rendering would not make its work faster.

For this demo the static app is the smaller answer. For a public parts catalogue, where most visitors come from a search engine, the machine pages alone would be reason enough for Next.js.
