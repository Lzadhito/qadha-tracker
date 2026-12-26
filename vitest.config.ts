import { defineConfig } from "vitest/config"
import tsconfigPaths from "vite-tsconfig-paths"

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    // e2e/ belongs to Playwright.
    include: ["{app,test}/**/*.test.ts"],
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
  },
})
