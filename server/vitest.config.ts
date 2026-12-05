import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Test files share one test database, so run them one after another.
    fileParallelism: false,
    testTimeout: 20000,
  },
});
