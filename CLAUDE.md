# Working rules

SerialFit answers "does this part fit my machine?" by serial number, and has a desk where data stewards fix the data problems that make answers Unknown. Before you start, read `docs/domain.md` for the rules and terms, and `docs/api.md` for the endpoints.

## Code

- `src/core` is pure: no React, no browser APIs, no network. It holds the data generator, the fit resolver, the issue detector and the fix applier. The server and the tests use it.
- The dataset is synthetic and deterministic (fixed seed). Planted data problems are exported as ground truth; the detector must find exactly those.
- Unknown is a real answer. Never turn Unknown into Fits or No fit to make a screen look better. Every answer carries its evidence.
- State: URL owns shareable view state (Zod-validated search params), TanStack Query owns server data, Redux owns the desk's unsaved session, local state owns short-lived UI. Never copy Query data into Redux.
- Validate everything that crosses a boundary (request params, request bodies, the sandbox cookie, localStorage) with Zod.
- Schemas use `zod/mini` (bundle budget).
- `src/core`, `server/` and `api/` import each other with relative paths and an explicit `.ts` extension (`./fit/resolve.ts`), so Node runs them without a build. No `@/` alias there. Browser code may import `@/core/...`.
- Only `src/main.tsx` reads `import.meta.env`; it passes the values down (Jest cannot load `import.meta`).
- Write `null` for "no value". Use `undefined` only where React or the platform needs it.
- Prefer the smallest change. No speculative options, layers or abstractions.
- Do not add `useMemo`, `useCallback` or `memo` without a measurement that shows the need.
- User-facing text: short, plain English. No em dashes.
- Accessibility: WCAG 2.2 AA. Status is never shown by colour alone. The axe tests allow no violation of any severity.
- Invented makes, models and part numbers only. No real company, equipment-maker or parts-seller names, logos or data anywhere.

## Tools

- Run every tool in the Nix shell: direnv, or `nix develop -c <command>`. No global installs.
- Before you finish: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm size`, `pnpm e2e`, `pnpm build-storybook`, `pnpm test-storybook`, then after staging `gitleaks git --pre-commit --staged --redact --no-banner`.
- `docs/deploy.md` has the steps and checks for Vercel. After a visible change to the demo screens, run `pnpm build && pnpm screenshots`.
- Lint and format: `oxlint` (`oxlint.config.ts`: the Cloudflare preset, the `ai-deslop` rules, type-aware) and `oxfmt` (`pnpm format`). Fix a finding instead of silencing it. If a rule is wrong for one line, use `oxlint-disable-next-line <rule> -- <reason>`; if it is wrong for the project, turn it off in the config with a reason. A type assertion outside tests and scripts needs a `// SAFETY:` comment that says why it holds. After `oxlint --fix`, read the diff: it can turn an `interface` that must merge into a `type`.
- React Compiler is off, and its lint rules are on. `docs/performance.md` has the measurement and how to turn it on.
- `src/components/ui` is shadcn/ui on Base UI (`base-nova` in `components.json`), cut down to the parts we use, with `cva` for variants. No Radix. Two measured exceptions (`docs/performance.md`): `cn` only joins class names, so mark a class that overrides the component's own with `!`; and `Button` is a plain `<button>`. After `shadcn add`, bring the new file in line with both.
- Anything that imports `@base-ui/react` loads with `lazy()` inside `LazyDialog`, never in the first load.
- What a page shows while its chunk loads (its heading above all) stays in the main bundle and must not mount again when the chunk arrives: that costs LCP.
- `@playwright/test` must have the version of `playwright-driver` in `flake.lock`.
- Commits: Conventional Commits, author `Shubham Pawar <31388020+shubham-cpp@users.noreply.github.com>`, no Co-Authored-By line. `.claude/` and `.reviews/` are never committed.
- Never commit secrets. Never push or deploy without the owner's explicit approval.
