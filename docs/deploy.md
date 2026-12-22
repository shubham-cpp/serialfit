# Deploy

The app runs on Vercel as static files and one function (`api/index.ts`). `vercel.json` holds the build command, the rewrites and the headers.

Nothing has been deployed yet.

## Set up the project

1. Import the repository in Vercel. Keep the root directory. The framework, commands and output folder come from `vercel.json`.
2. No environment variable is required. If you want one from the table below, add it for Preview and Production before the build.
3. Add a rate limit on `/api` in Vercel's firewall. Replaying or previewing 30 fixes takes about 100 to 150 ms of CPU. Leave room for normal use: resting on a link loads its data, and a reload of the desk sends up to 30 requests, one for each staged fix.
4. Deploy a preview, run the [checks](#check-the-preview), then promote it.
5. Do the [last edits](#after-the-first-deploy).

| Variable                       | Value | Needed       | Why                                                                                                           |
| ------------------------------ | ----- | ------------ | ------------------------------------------------------------------------------------------------------------- |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`   | No           | Only if the build log does not end up on pnpm 12.9.0.                                                         |
| `VITE_SENTRY_DSN`              | A DSN | No           | Error reports. Also needs the change below.                                                                   |
| `NODEJS_HELPERS`               | `0`   | Probably not | Turns off Vercel's request helpers, if they read a body before Express does. The local build did not need it. |

Node needs no setting: `engines` in `package.json` asks for 24.x, the version of the Nix shell and the Docker image.

### With Sentry

The headers on Vercel are static. Change `connect-src 'self'` in `vercel.json` to `connect-src 'self' https://<host>`, where `<host>` is the part of the DSN between `@` and the last `/`. Without this the browser blocks every report. [What a report holds](api.md#logs-and-error-reports).

## Check the preview

- The build log names pnpm 12.9.0 and shows no `error TS`. The function builder prints type errors, but does not fail on them.
- The demo works: save three fixes, reload, and Unknown stays 0.
- In the browser's network panel, the saved cookie is `HttpOnly`, `Secure` and `SameSite=Lax`, and the page has its `Content-Security-Policy`.
- A `text/plain` body is rejected. In the console of the preview's page, after "Reset demo data", this must print 400. It is a valid fix without the JSON content type:

  ```js
  const body = JSON.stringify({
    fixes: [{ kind: 'extend', issueId: 'gap.bv-varde25.fk001.30000-31999', rowId: 'r00281' }],
  });
  fetch('/api/fixes', { method: 'POST', body }).then((r) => console.log(r.status));
  ```

- A file that does not exist, such as `/assets/nope.js`, is a 404 and not the page. Look at its `Cache-Control` too: `vercel.json` sets a year of caching on every `/assets` path. If the 404 has it, a browser could remember a missing file for a year, so fix that before promoting. `pnpm start` does not send it on a 404.

## After the first deploy

- [ ] `README.md`: put the live address in the TODO line at the top, and uncomment it.
- [ ] `src/routes/about.tsx`: replace the TODO with links to the repository and the live demo.
- [ ] This page: remove "Nothing has been deployed yet."

Storybook is not published. `pnpm storybook` runs it locally.

## Checked locally

On 2026-12-22, `vercel build --prod` (CLI 69.7.0, no account) gave the files of `dist` and one `nodejs24.x` function, with no type errors.
On the built function, a save, the reset, and the rejection of `text/plain` and cross-site requests gave the expected answers.
Vercel's own network and firewall were not covered. That is what the preview is for.
