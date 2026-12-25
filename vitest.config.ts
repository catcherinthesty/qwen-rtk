import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The .cjs hook tests are plain node scripts (node:assert + spawnSync),
    // run via `npm run test:pretooluse` / `npm run test:posttooluse`.
    // Vitest collects only the TypeScript and ESM suites.
    include: ['**/*.test.ts', '**/*.test.mjs'],
  },
});