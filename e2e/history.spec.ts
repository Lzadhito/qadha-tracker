import { expect, test } from "./app"

const entries = (page: import("@playwright/test").Page) => page.locator('a[href^="/history/"]')

test("filters entries and hides the baseline", async ({ app, page, supabase }) => {
  supabase.seedPrayer({ prayer: "subuh", anchor: "isya", entry_type: "qadha", amount: -1, logged_at: "2026-03-10T05:00:00Z" })
  supabase.seedPrayer({ prayer: "asar", entry_type: "adjustment", amount: 3, logged_at: "2026-03-09T05:00:00Z" })
  supabase.seedFasting({ entry_type: "qadha", amount: -1, logged_at: "2026-03-08T05:00:00Z" })
  await app.openHome()
  await page.getByText(app.t("calendar.viewHistory")).click()
  await expect(app.heading("history.title")).toBeVisible()
  await expect(entries(page)).toHaveCount(3)
  await expect(entries(page).first()).toContainText(app.t("history.afterAnchor", { anchor: app.prayerName("isya") }))

  await page.getByRole("tab", { name: app.t("history.fasting"), exact: true }).click()
  await expect(entries(page)).toHaveCount(1)
  await page.getByRole("tab", { name: app.t("history.prayer"), exact: true }).click()
  await expect(entries(page)).toHaveCount(2)
  await page.getByRole("tab", { name: app.t("history.adjustment"), exact: true }).click()
  await expect(entries(page)).toHaveCount(1)
  await expect(entries(page)).toContainText("+3")
  await app.goBack()
  await expect(app.homeTitle()).toBeVisible()
})

test("loads older entries while scrolling", async ({ app, page, supabase }) => {
  for (let i = 0; i < 60; i++) {
    supabase.seedPrayer({ prayer: "subuh", entry_type: "qadha", amount: -1, logged_at: new Date(Date.UTC(2026, 1, 1, 0, i)).toISOString() })
  }
  await page.goto("/history")
  await expect(entries(page).first()).toBeVisible()
  await expect(async () => {
    await entries(page).last().scrollIntoViewIfNeeded()
    await page.mouse.wheel(0, 2000)
    await expect(entries(page)).toHaveCount(60, { timeout: 500 })
  }).toPass()
  await expect(app.heading("history.title")).toBeVisible()
})

test("deletes an entry after confirming", async ({ app, page, supabase }) => {
  supabase.seedPrayer({ prayer: "maghrib", entry_type: "qadha", amount: -1, logged_at: "2026-03-10T05:00:00Z" })
  await app.openHome()
  await app.expectRemaining("maghrib", 9)
  await page.getByText(app.t("calendar.viewHistory")).click()
  await entries(page).click()
  await expect(app.heading("history.entryDetail")).toBeVisible()
  await app.button("history.deleteEntry").click()
  await page.getByRole("alertdialog", { name: app.t("history.deleteConfirm") }).getByRole("button", { name: app.t("common.delete") }).click()
  await expect(app.heading("history.title")).toBeVisible()
  await expect(entries(page)).toHaveCount(0)
  await app.goBack()
  await app.expectRemaining("maghrib", 10)
})
