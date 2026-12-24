import { defineConfig } from 'oxfmt';

export default defineConfig({
  singleQuote: true,
  printWidth: 100,
  ignorePatterns: ['LICENSE', 'pnpm-lock.yaml', 'src/routeTree.gen.ts', 'taste/**'],
});
