import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    'dist',
    'storybook-static',
    'coverage',
    'playwright-report',
    'test-results',
    'src/routeTree.gen.ts',
    '.direnv',
    '.tmp',
    '.tanstack',
    '.vercel',
    'taste',
    '.claude',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat['recommended-latest'],
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // src/core is pure and deterministic (CLAUDE.md). tsconfig.core.json has no DOM or Node types
    // and a rootDir, so browser globals and imports out of the folder already fail typecheck.
    // Lint adds what tsc cannot see: packages that tie it to the UI, and unseeded randomness/time.
    files: ['src/core/**/*.ts'],
    ignores: ['src/core/**/*.test.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded generator.' },
        {
          object: 'Date',
          property: 'now',
          message: 'Pass the time in; the core is deterministic.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-*',
                'react/*',
                '@tanstack/*',
                '@reduxjs/*',
                'redux',
                'node:*',
              ],
              message: 'src/core is pure: no UI, state or Node packages.',
            },
            {
              group: ['@/*'],
              message: 'Use a relative import with a .ts extension, so Node can run the core.',
            },
          ],
        },
      ],
    },
  },
  {
    // Browser code reaches the core only through its small client entry: the rest of the core
    // (generator, catalogue, detector) must stay out of the bundle. Type-only imports are free.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/core/**', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // @/core and anything under it except @/core/client, and relative paths into core.
              regex: '^(@/core(?!/client$)(/.*)?|(\\.\\.?/)+(.*/)?core(/.*)?)$',
              allowTypeImports: true,
              message: 'Browser code imports the core only through @/core/client.',
            },
            {
              // The server stays out of the bundle; the HTTP types live in src/api-client/types.
              regex: '^(\\.\\.?/)+(.*/)?(server|api)(/.*)?$',
              message: 'Browser code must not import server code.',
            },
          ],
        },
      ],
    },
  },
  {
    // The server runs in plain Node, so no alias (see CLAUDE.md, import style).
    files: ['server/**/*.ts', 'api/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/*'],
              message: 'Use a relative import with a .ts extension, so Node can run the server.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['*.{js,ts}', 'e2e/**', '.storybook/main.ts', 'server/**', 'api/**', 'scripts/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node } },
  },
]);
