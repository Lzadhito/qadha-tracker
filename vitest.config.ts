import { defineConfig } from "vitest/config"
import tsconfigPaths from "vite-tsconfig-paths"

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    // e2e/ belongs to Playwright.
    include: ["{app,test}/**/*.test.ts"],
    environment: "happy-dom",
    // app/lib/supabase.ts refuses to load without these; no test talks to Supabase.
    env: { VITE_SUPABASE_URL: "https://stub.supabase.co", VITE_SUPABASE_ANON_KEY: "stub" },
    globals: true,
    setupFiles: ["./test/setup.ts"],
  },
})
