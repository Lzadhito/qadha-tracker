import { expect, test } from "./app"
import saved from "./fixtures/react-storage.json" with { type: "json" }
import type { Row } from "./supabase-stub"

// What the React version (before the move to Solid) left on a phone that was offline: two logged
// Fajr, an undone Asr and a logged fast, none of them synced. See device-data-continuity.
test.use({ locale: "id-ID", signedIn: false })

test.beforeEach(async ({ context, supabase }) => {
  for (const [table, rows] of Object.entries(structuredClone(saved.server)))
    supabase.tables[table as keyof typeof saved.server] = rows as Row[]
  await context.addInitScript((storage) => {
    if (localStorage.getItem("e2e-seeded")) return
    localStorage.setItem("e2e-seeded", "1")
    for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value)
  }, saved.storage)
})

test("unsynced logs from the previous version are shown, then synced once", async ({ app, page, supabase }) => {
  supabase.offline = true
  await app.openHome() // still signed in and onboarded
  await app.expectRemaining("subuh", 8)
  await app.expectTodayCount("subuh", 2)
  await app.expectRemaining("asar", 10)
  await app.expectTodayCount("asar", 0)
  await expect(page.getByText(app.t("fastingCard.daysRemaining", { count: 4 }))).toBeVisible()
  await app.expectPending(4)

  supabase.offline = false
  await page.reload()
  await app.expectPending(0)
  await app.expectRemaining("subuh", 8)
  await app.expectRemaining("asar", 10)
  expect(supabase.added("prayer_ledger", "qadha").map((r) => r.prayer)).toEqual(["subuh", "subuh"])
  expect(supabase.added("fasting_ledger", "qadha")).toHaveLength(1)
})

test("the name and language from the previous version are kept", async ({ app, page }) => {
  await page.goto("/settings")
  await expect(app.heading("settings.title")).toBeVisible()
  await expect(app.field("settings.displayName")).toHaveValue("Budi")
})
