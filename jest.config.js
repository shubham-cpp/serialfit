const shared = {
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  // .tmp is TMPDIR for every tool in the dev shell, .direnv holds the shell, .vercel the output of
  // `vercel build`; never crawl them.
  modulePathIgnorePatterns: ['<rootDir>/.tmp/', '<rootDir>/.direnv/', '<rootDir>/.vercel/'],
};

/** @type {import('jest').Config} */
export default {
  // The first test of a file also loads the page's code, which can pass 5 s on a busy machine.
  testTimeout: 15_000,
  projects: [
    {
      // Browser code and its tests.
      displayName: 'web',
      testEnvironment: 'jsdom',
      testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
      testPathIgnorePatterns: [
        '/node_modules/',
        '<rootDir>/src/core/',
        '<rootDir>/src/api-client/',
      ],
      setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
      ...shared,
    },
    {
      // The pure core and the server run in Node, with no DOM to lean on. The API client's tests
      // run here too: they need fetch, Request and Response, which jsdom does not have.
      displayName: 'node',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/{src/core,src/api-client,server}/**/*.test.ts'],
      ...shared,
    },
  ],
  collectCoverageFrom: [
    '{src,server,api}/**/*.{ts,tsx}',
    '!src/**/*.stories.tsx',
    '!**/*.test.{ts,tsx}',
    '!src/test/**',
    '!src/main.tsx',
    '!src/api-client/types.ts',
    // Entry files: they only read the environment and start a server (checked by `pnpm start`).
    '!server/local.ts',
    '!src/devtools.tsx',
    '!src/routeTree.gen.ts',
  ],
  coverageReporters: ['text-summary', 'lcov'],
};
