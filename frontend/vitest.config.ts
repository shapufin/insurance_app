import { defineConfig } from "vitest/config";

// Unit tests only. The Playwright specs in e2e/ and e2e-parity/ run under their own configs.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
