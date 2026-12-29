import { defineConfig } from "@playwright/test"

// Runs against the production build, because the service worker only exists there. Supabase is
// stubbed in the browser (e2e/supabase-stub.ts), so no project or network is needed.
const PORT = 4174

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  timeout: 20_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: "Asia/Jakarta",
    viewport: { width: 390, height: 844 },
    actionTimeout: 5_000,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "id", use: { locale: "id-ID" } },
    { name: "en", use: { locale: "en-US" } },
  ],
  webServer: {
    command: "bun run build && bun run start",
    url: `http://localhost:${PORT}`,
    env: {
      PORT: String(PORT),
      VITE_SUPABASE_URL: "https://stub.supabase.co",
      VITE_SUPABASE_ANON_KEY: "stub",
      VITE_SIDE_QUEST_DAYS_URL: "https://sidequest.stub/workout-days",
    },
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
  },
})
