# Build tools

Vite builds the app. Babel runs in the tests, and in development for the hot reload of the router's plugin. It is not part of a production build. Node runs the server as it is.

| Job                    | Tool                                | Config                                       |
| ---------------------- | ----------------------------------- | -------------------------------------------- |
| Dev server, app bundle | Vite 8 (Rolldown and Oxc, in Rust)  | `vite.config.ts`                             |
| Tests                  | Jest 30 with `babel-jest`           | `jest.config.js`, `babel.config.json`        |
| Server and API         | Node 24, which strips the types     | none: `node server/local.ts`                 |
| Types                  | `tsc -b`, which writes no code      | `tsconfig.*.json`, one for each kind of code |
| Lint, format           | Oxlint and Oxfmt (Oxc, in Rust)     | `oxlint.config.ts`, `oxfmt.config.ts`        |
| Bundle budgets         | `size-limit` on Vite's own manifest | `.size-limit.js`                             |

No step above checks types except `tsc`. The others only remove them, so `pnpm typecheck` is a check of its own in CI.

## Vite or Webpack

This app is new, runs in current browsers and needs nothing special from its bundler, so Vite is the smaller choice. Webpack would be right for a codebase that depends on its loaders and plugins, or that shares code between separately deployed apps at run time with Module Federation.

Moving this app to Webpack would need an HTML plugin, a loader for TypeScript and one for CSS with PostCSS for Tailwind, the router's Webpack plugin, `DefinePlugin` in place of `import.meta.env`, and a rewrite of `.size-limit.js`, which reads Vite's manifest. The app code would stay as it is.

## Why the tests use Babel

- `jest.mock()` must run before the imports of a test file. `babel-jest` moves it there. A plain TypeScript transform does not.
- Jest's coverage counts lines with a Babel plugin, so there is one transform and not two.
- Jest runs CommonJS here, and `@babel/preset-env` turns the ES modules into it, for the Node version in use.

`@swc/jest` does the same and is faster. It would be one more compiler with a config of its own, for a suite that is quick enough. The cost of Babel here is that tests and build use different compilers. The end-to-end tests cover that: they run the real build.

Jest cannot load `import.meta.env`. That is why only `src/main.tsx` reads it, and passes the values down.
