import type { Page } from "@playwright/test"
import { expect, test, type App } from "./app"
import { UID } from "./supabase-stub"

const TODAY = "2026-03-12"
const habit = {
  id: "q1", user_id: UID, name: "Qadha", kind: "check", target: null, since: null, weekdays: [], group_id: null,
  details: { link: "qadha" }, created_at: "2026-03-10T03:00:00Z",
}

// The card, whose link says what a tap does
const card = (app: App, page: Page, action: string, name = "Qadha") =>
  page.getByRole("link", { name: `${name}: ${app.t(`qadhaHabit.${action}`)}`, exact: true })

test("whoever set up qadha before gets the habit, once", async ({ app, page, supabase }) => {
  supabase.tables.habit_imports = []
  supabase.seedPrayer({ prayer: "subuh", entry_type: "qadha", amount: -1, logged_at: "2026-03-05T05:00:00Z" })
  await page.goto("/habits")
  await expect(card(app, page, "log", app.t("habits.presets.qadha"))).toBeVisible()
  await expect.poll(() => supabase.tables.habit_imports).toMatchObject([{ link: "qadha" }])
  expect(supabase.tables.habits).toMatchObject([{ name: app.t("habits.presets.qadha"), details: { link: "qadha" } }])
  // Earlier days stay as they were
  expect(supabase.tables.habit_logs).toEqual([])

  await app.button("habits.presets.qadha").click()
  await page.getByRole("button", { name: app.t("habits.remove") }).click()
  await expect(page.getByText(app.t("qadhaHabit.removeBody"))).toBeVisible()
  await page.getByRole("alertdialog").getByRole("button", { name: app.t("habits.remove") }).click()
  await expect.poll(() => supabase.tables.habits).toEqual([])
  await page.reload()
  await expect(page.getByText(app.t("habits.empty"))).toBeVisible()
  // The counts are untouched and still within reach
  await page.getByRole("link", { name: app.t("nav.settings") }).click()
  await page.getByRole("link", { name: app.t("nav.qadha"), exact: true }).click()
  await app.expectRemaining("subuh", 9)
})

test("logging on the qadha page ticks the habit, and undoing unticks it", async ({ app, page, supabase }) => {
  supabase.tables.habits = [habit]
  await page.goto("/habits")
  await card(app, page, "log").click()
  await app.expectRemaining("subuh", 10)
  await app.logButton("subuh").click()
  await page.getByRole("link", { name: app.t("common.back") }).click()
  await expect(card(app, page, "logMore")).toBeVisible()
  await expect(page.getByText(app.t("habits.todayDone"))).toBeVisible()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ day: TODAY, value: 1 }])

  await card(app, page, "logMore").click()
  await app.undoButton("subuh").click()
  await page.getByRole("link", { name: app.t("common.back") }).click()
  await expect(card(app, page, "log")).toBeVisible()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ day: TODAY, value: 0 }])
})

test("days logged on another device count, but not from before the habit", async ({ app, page, supabase }) => {
  supabase.tables.habits = [habit]
  supabase.seedPrayer({ prayer: "asar", entry_type: "qadha", amount: -1, logged_at: "2026-03-09T05:00:00Z" })
  supabase.seedPrayer({ prayer: "asar", entry_type: "qadha", amount: -1, logged_at: "2026-03-11T05:00:00Z" })
  supabase.seedFasting({ entry_type: "qadha", amount: -1, logged_at: "2026-03-12T05:00:00Z" })
  await page.goto("/habits")
  await expect(card(app, page, "logMore")).toBeVisible()
  await expect.poll(() => supabase.tables.habit_logs.map((l) => l.day).sort()).toEqual(["2026-03-11", TODAY])
})

test("the reasons for qadha can be read again from its page", async ({ app, page }) => {
  await app.openHome()
  await page.getByRole("link", { name: app.t("whyQadha.title") }).click()
  await expect(app.heading("whyQadha.agree")).toBeVisible()
  await app.goBack()
  await expect(app.homeTitle()).toBeVisible()
})

test("a paid-off habit stops being due, and is due again once something is owed", async ({ app, page, supabase }) => {
  supabase.tables.habits = [habit]
  // Everything seeded is made up, on a day before the habit
  for (const prayer of ["subuh", "zuhur", "asar", "maghrib", "isya"]) {
    supabase.seedPrayer({ prayer, entry_type: "qadha", amount: -10, logged_at: "2026-03-01T05:00:00Z" })
  }
  supabase.seedFasting({ entry_type: "qadha", amount: -5, logged_at: "2026-03-01T05:00:00Z" })
  await page.goto("/habits")
  await expect(page.getByText(app.t("qadhaHabit.paidOff"))).toBeVisible()
  await expect(page.getByText(app.t("habits.nothingToday"))).toBeVisible()
  await expect.poll(() => supabase.tables.habits[0].details).toMatchObject({ paidOff: TODAY })

  supabase.seedPrayer({ prayer: "subuh", entry_type: "adjustment", amount: 3, logged_at: "2026-03-12T05:00:00Z" })
  await page.reload()
  await expect(page.getByText(app.t("habits.todayDone"))).toBeVisible()
  await expect.poll(() => (supabase.tables.habits[0].details as { paidOff?: string }).paidOff).toBeUndefined()
})

test("counts stay right past one page of history", async ({ app, supabase }) => {
  for (let i = 0; i < 1005; i++) supabase.seedPrayer({ prayer: "subuh", entry_type: "adjustment", amount: 1, logged_at: "2026-02-01T05:00:00Z" })
  supabase.seedPrayer({ prayer: "subuh", entry_type: "adjustment", amount: -1000, logged_at: "2026-02-02T05:00:00Z" })
  await app.openHome()
  await app.expectRemaining("subuh", 15)
})
