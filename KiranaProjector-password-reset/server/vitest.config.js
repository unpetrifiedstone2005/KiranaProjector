import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test' }, // silences request logs and 500-error console output
    fileParallelism: false, // API tests share one database, so run files one after another
    hookTimeout: 120000, // the first in-memory MongoDB start may download a binary
    testTimeout: 20000,
  },
});
