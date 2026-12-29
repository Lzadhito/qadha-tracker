import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true, conditions: ["browser", "development"] },
  test: {
    // e2e/ belongs to Playwright.
    include: ["{app,test}/**/*.test.ts"],
    environment: "happy-dom",
    // app/lib/supabase.ts refuses to load without these; no test talks to Supabase.
    env: { VITE_SUPABASE_URL: "https://stub.supabase.co", VITE_SUPABASE_ANON_KEY: "stub", VITE_SIDE_QUEST_DAYS_URL: "" },
    // Left to Node, Solid resolves to its server build, where nothing is reactive.
    server: { deps: { inline: [/solid/] } },
    globals: true,
    setupFiles: ["./test/setup.ts"],
  },
})
