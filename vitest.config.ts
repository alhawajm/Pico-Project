import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "tests/e2e/**", "var/railway-showcase/**"],
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
