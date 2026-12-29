import { expect, test } from "./app"
import { UID } from "./supabase-stub"

const habit = (id: string, name: string, more: Record<string, unknown>) => ({
  id, user_id: UID, name, kind: "check", target: null, since: null, weekdays: [], group_id: null, details: {}, ...more,
})

test("the calendar shows a month and a year, and what was done on a day", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(
    habit("h1", "Quran", { created_at: "2025-12-20T00:00:00Z" }),
    habit("h2", "Water", { kind: "count", target: 4, created_at: "2026-03-05T00:00:00Z" })
  )
  for (const [habit_id, day, value] of [["h1", "2026-02-10", 1], ["h1", "2026-03-04", 1], ["h1", "2026-03-10", 1], ["h2", "2026-03-10", 2]] as const)
    supabase.tables.habit_logs.push({ habit_id, user_id: UID, day, value })
  await page.goto("/habits")
  await expect(page.getByRole("tab", { name: app.t("habitCalendar.week") })).toHaveAttribute("aria-selected", "true")
  await page.getByRole("tab", { name: app.t("habitCalendar.month") }).click()

  const day = (n: number) => page.getByRole("button", { name: new RegExp(`, ${n} (Maret|March) 2026:`) })
  await expect(day(4)).toHaveAttribute("data-level", "4") // Water did not exist yet
  await expect(day(10)).toHaveAttribute("data-level", "3")
  await expect(day(9)).toHaveAttribute("data-level", "0")
  await expect(day(13)).toBeDisabled()
  await expect(app.button("calendar.next")).toBeDisabled()

  await day(10).click()
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByText("Quran")).toBeVisible()
  await expect(sheet.getByText(`2 ${app.t("habits.of", { target: 4, unit: "" })}`.trim())).toBeVisible()
  await sheet.getByRole("button", { name: app.t("common.close") }).click()

  // Ticking today fills it in
  await page.getByRole("checkbox", { name: "Quran", exact: true }).click()
  await expect(day(12)).toHaveAttribute("data-level", "2")

  await page.getByRole("tab", { name: app.t("habitCalendar.year") }).click()
  await expect(page.getByText(app.t("habitCalendar.fullDays", { count: 2 }), { exact: true })).toBeVisible()
  await app.button("habitCalendar.previousYear").click()
  await expect(page.getByRole("heading", { name: "2025" })).toBeVisible()
  await expect(app.button("habitCalendar.previousYear")).toBeDisabled()
  await app.button("habitCalendar.nextYear").click()
  await page.getByRole("button", { name: /^(Februari|February) 2026/ }).click()
  await expect(page.getByRole("heading", { name: /^(Februari|February) 2026/ })).toBeVisible()

  // The chosen view is remembered
  await page.getByRole("tab", { name: app.t("habitCalendar.week") }).click()
  await page.reload()
  await expect(page.getByRole("tab", { name: app.t("habitCalendar.week") })).toHaveAttribute("aria-selected", "true")
})
