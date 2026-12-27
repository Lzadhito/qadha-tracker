import { expect, test } from "./app"
import { UID } from "./supabase-stub"

test("adds a check habit from its examples and marks it done", async ({ app, page }) => {
  await app.openHome()
  await page.getByRole("link", { name: app.t("nav.habits") }).click()
  await expect(page.getByRole("heading", { name: app.t("habits.title") })).toBeVisible()

  await page.getByRole("button", { name: app.t("habits.add") }).click()
  await page.getByRole("button", { name: new RegExp(app.t("habits.kind.check")) }).click()
  const example = app.t("habits.examples.check").split("|")[0]
  await page.getByRole("button", { name: example, exact: true }).click()
  await page.getByRole("button", { name: app.t("habits.save") }).click()

  const card = page.getByRole("heading", { name: example, exact: true })
  await expect(card).toBeVisible()
  await page.getByRole("button", { name: app.t("habits.markDone") }).click()
  await expect(page.getByRole("button", { name: app.t("habits.doneToday") })).toBeVisible()
  await expect(page.getByText(app.t("habits.streak", { count: 1 }))).toBeVisible()
})

const TODAY = "2026-03-12"
const habit = (id: string, name: string) => ({
  id, user_id: UID, name, kind: "check", target: null, since: null, weekdays: [], created_at: "2026-03-01T00:00:00Z",
})

test("keeps habits and marks made offline, then uploads them", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "Old habit"))
  await page.goto("/habits")
  await expect(page.getByRole("heading", { name: "Old habit" })).toBeVisible()

  supabase.offline = true
  await page.getByRole("button", { name: app.t("habits.markDone") }).click()
  await page.getByRole("button", { name: app.t("habits.add") }).click()
  await page.getByRole("button", { name: new RegExp(app.t("habits.kind.check")) }).click()
  await page.getByRole("textbox", { name: app.t("habits.name") }).fill("Made offline")
  await page.getByRole("button", { name: app.t("habits.save") }).click()
  await expect(page.getByRole("heading", { name: "Made offline" })).toBeVisible()

  supabase.offline = false
  await page.reload()
  await expect.poll(() => supabase.tables.habits.map((h) => h.name)).toEqual(["Old habit", "Made offline"])
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ habit_id: "h1", day: TODAY, value: 1 }])
  await expect(page.getByRole("heading", { name: "Made offline" })).toBeVisible()
  await expect(page.getByRole("button", { name: app.t("habits.doneToday") })).toHaveCount(1)
})

test("a change here does not erase what another phone saved", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "First"))
  await page.goto("/habits")
  await expect(page.getByRole("heading", { name: "First" })).toBeVisible()

  // Meanwhile on another phone
  supabase.tables.habits.push(habit("h2", "Second"))
  supabase.tables.habit_logs.push({ habit_id: "h1", user_id: UID, day: "2026-03-11", value: 1 })
  await page.getByRole("button", { name: app.t("habits.markDone") }).click()

  await expect(page.getByRole("heading", { name: "Second" })).toBeVisible()
  await expect(page.getByText(app.t("habits.streak", { count: 2 }))).toBeVisible()
  expect(supabase.tables.habits).toHaveLength(2)
  expect(supabase.tables.habit_logs).toHaveLength(2)
})

test("does not upload another account's habits", async ({ app, page, supabase }) => {
  await app.openHome()
  await page.evaluate(() =>
    localStorage.setItem(
      "qadha:habits:v1",
      JSON.stringify({ uid: "someone-else", habits: [{ id: "x", name: "Private", kind: "check" }], logs: {}, pending: { "habit:x": "1" } })
    )
  )
  await page.goto("/habits")
  await expect.poll(() => supabase.calls).toContain("GET /rest/v1/habit_logs")
  await expect(page.getByText("Private")).toHaveCount(0)
  expect(supabase.tables.habits).toHaveLength(0)
})

test("joins a group by code and marks a shared habit without being able to remove it", async ({ app, page, supabase }) => {
  supabase.hiddenGroups = [{ id: "g1", name: "Family", invite_code: "ABCD1234", created_by: "spouse" }]
  supabase.hiddenHabits = [{ ...habit("s1", "Read together"), user_id: "spouse", group_id: "g1" }]
  await app.openHome()
  await page.goto("/habits")
  const code = page.getByRole("textbox", { name: app.t("habits.inviteCode") })
  const join = page.getByRole("button", { name: app.t("habits.joinGroup"), exact: true })

  await code.fill("WRONG")
  await join.click()
  await expect(page.getByText(app.t("habits.groupFailed"))).toBeVisible()

  await code.fill("abcd1234")
  await join.click()
  await expect(page.getByRole("heading", { name: "Read together" })).toBeVisible()
  await expect(page.getByRole("button", { name: app.t("habits.remove") })).toHaveCount(0)

  await page.getByRole("button", { name: app.t("habits.markDone") }).click()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ habit_id: "s1", user_id: UID, value: 1 }])
  expect(supabase.tables.habits).toMatchObject([{ id: "s1", user_id: "spouse" }])
})
