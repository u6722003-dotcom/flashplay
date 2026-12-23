import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Each worker has its own test database (tests/helpers.ts), so files can run side by side.
    maxWorkers: 4,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
