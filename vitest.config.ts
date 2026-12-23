import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/src/**/*.test.ts'],
    // Some tests go through ten million stars or walk whole streets, which takes a while on a busy computer.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
