import cloudflare from '@cloudflare/oxlint-config';
import { configs as deslop } from 'ai-deslop';
import { defineConfig } from 'oxlint';

/** Turns off every rule of a plugin that the shared config sets. */
const without = (plugin: string) =>
  Object.fromEntries(
    Object.keys(cloudflare.rules ?? {})
      .filter((rule) => rule.startsWith(`${plugin}/`))
      .map((rule) => [rule, 'off' as const]),
  );

const TESTS = [
  '**/*.test.{ts,tsx}',
  '**/*.stories.tsx',
  '.storybook/**',
  'e2e/**',
  'src/test/**',
  'jest.setup.ts',
];

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  plugins: [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'react',
    'jsx-a11y',
    'import',
    'promise',
    'jest',
  ],
  jsPlugins: ['ai-deslop'],
  categories: { correctness: 'error', suspicious: 'error', perf: 'error' },
  options: { typeAware: true, reportUnusedDisableDirectives: 'error' },
  ignorePatterns: ['src/routeTree.gen.ts', 'taste/**', '.claude/**', '.reviews/**'],
  settings: { jest: { version: 30 } },
  rules: {
    ...deslop.recommended.rules,
    // The same rules again: `deslop` has these, and the tests run in Jest.
    ...without('quality'),
    ...without('vitest'),

    // Our style, where the preset has another one.
    curly: ['error', 'multi-line'],
    'typescript/array-type': ['error', { default: 'array' }],
    'typescript/consistent-type-definitions': ['error', 'type'],
    'typescript/restrict-template-expressions': ['error', { allowNumber: true }],
    'import/no-unassigned-import': ['error', { allow: ['**/*.css', '@testing-library/jest-dom'] }],
    // Safari drops the list role when list-style is none.
    'jsx-a11y/no-redundant-roles': ['error', { ul: ['list'] }],

    // Wrong or too strict here.
    'react/react-in-jsx-scope': 'off', // The JSX runtime needs no import.
    'react-perf/jsx-no-new-function-as-prop': 'off', // Nothing is memoized (docs/performance.md).
    'unicorn/numeric-separators-style': 'off', // Serial numbers, not amounts.
    'unicorn/consistent-function-scoping': 'off', // A helper may stay next to its only use.
    'import/consistent-type-specifier-style': 'off', // `import type` for types only, else inline.
    'import/no-namespace': 'off', // `import * as z` is how zod/mini is made to be used.
    'promise/valid-params': 'off', // Takes `z.catch` for a promise.
    'jsx-a11y/prefer-tag-over-role': 'off', // <output> is for the result of a form.
    'typescript/consistent-return': 'off', // tsc knows which switches are exhaustive.
    'typescript/no-unsafe-type-assertion': 'off', // `require-safety-comment` asks for the reason.
    'oxc/no-async-endpoint-handlers': 'off', // Express 5 catches what an async handler throws.
    'jsx-a11y/control-has-associated-label': 'off', // Takes a spacer cell for a control; axe checks names.
    'deslop/no-array-filter-map': 'off', // Safari got iterator helpers only in 18.4.
    'oxc/no-map-spread': 'off', // Shared data is never changed, so it is copied.
    '@nkzw/no-instanceof': 'off', // Event targets and errors are told apart by class.
    'deslop/no-runtime-typeof': 'off', // How TypeScript narrows a union.
    'deslop/no-unknown-parameters': 'off', // Caught errors are unknown.
    'deslop/no-unsafe-dictionary-type': 'off', // Raw search params, before Zod.
    'deslop/no-known-value-widening': 'off', // Lookup tables are open on purpose.
    'deslop/no-shape-in-symbol-names': 'off', // A pipe fitting has a shape.
  },
  overrides: [
    {
      // The core is pure and deterministic. tsconfig.core.json keeps out browser globals and files
      // of other folders. Lint adds what tsc cannot see.
      files: ['src/core/**/*.ts'],
      excludeFiles: ['**/*.test.ts'],
      rules: {
        'no-restricted-properties': [
          'error',
          { object: 'Math', property: 'random', message: 'Use the seeded generator.' },
          { object: 'Date', property: 'now', message: 'Pass the time in: the core has no clock.' },
        ],
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  'react',
                  'react-*',
                  'react/**',
                  '@tanstack/**',
                  '@reduxjs/**',
                  'redux',
                  'node:*',
                ],
                message: 'src/core is pure: no UI, state or Node packages.',
              },
              { group: ['@/**'], message: 'Use a relative import with .ts, so Node can run it.' },
            ],
          },
        ],
      },
    },
    {
      // The generator, the catalogue, the detector and the server stay out of the bundle. Types are
      // free.
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: ['src/core/**', 'src/test/**', '**/*.test.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['@/core', '@/core/**', '!@/core/client', './**/core/**', '../**/core/**'],
                allowTypeImports: true,
                message: 'Browser code imports the core only through @/core/client.',
              },
              {
                group: ['../**/server/**', '../**/api/**'],
                allowTypeImports: true,
                message: 'Browser code must not import server code.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['server/**/*.ts', 'api/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              { group: ['@/**'], message: 'Use a relative import with .ts, so Node can run it.' },
            ],
          },
        ],
      },
    },
    {
      // They run one step after another, and print.
      files: ['scripts/**', 'server/local.ts', ...TESTS],
      rules: {
        'no-await-in-loop': 'off',
        'no-console': 'off',
        'no-promise-executor-return': 'off',
        'deslop/no-unknown-returns': 'off',
        'deslop/require-safety-comment-for-type-assertion': 'off',
      },
    },
    {
      // Tests build fakes and wrong input, and check through helpers.
      files: TESTS,
      rules: {
        'no-shadow': 'off',
        ...Object.fromEntries(
          [
            'expect-expect',
            'no-conditional-expect',
            'no-standalone-expect',
            'require-to-throw-message',
          ]
            // Oxlint reports Jest's rules under either name.
            .flatMap((rule) => [
              [`jest/${rule}`, 'off'],
              [`vitest/${rule}`, 'off'],
            ]),
        ),
        'react/display-name': 'off',
        'typescript/require-array-sort-compare': 'off',
        'unicorn/prefer-single-call': 'off',
        'deslop/no-call-only-assertions': 'off',
        'deslop/no-chained-type-assertions': 'off',
        'deslop/no-module-mocking': 'off',
        'deslop/no-repeated-expect-call': 'off',
        'deslop/prefer-literal-union': 'off',
      },
    },
  ],
});
