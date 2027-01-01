import { expect, test } from "./app"
import { UID } from "./supabase-stub"

const group = { id: "g1", name: "Morning Quran", invite_code: "ABCD1234", created_by: "rani", created_at: "2026-03-01T00:00:00Z" }
const habit = { id: "s1", user_id: "rani", name: "Read Quran", kind: "check", target: null, since: null, weekdays: [], group_id: "g1", details: {}, created_at: "2026-03-01T00:00:00Z" }

test.beforeEach(({ supabase }) => {
  supabase.hiddenGroups = [group]
  supabase.hiddenHabits = [habit]
  supabase.hiddenMembers = [{ group_id: "g1", user_id: "rani", name: "Rani" }]
})

test.describe("signed out", () => {
  test.use({ signedIn: false })

  test("an invite link shows who invites and keeps the code for after sign-in", async ({ app, page }) => {
    await page.goto("/join/abcd1234")
    await expect(page.getByRole("heading", { name: app.t("invite.title", { name: "Rani", group: "Morning Quran" }) })).toBeVisible()
    await expect(page.getByText("Read Quran")).toBeVisible()
    await app.button("invite.google").click()
    await page.waitForURL(/auth\/v1\/authorize/)
    await page.goto("/join/nothing")
    await expect(page.getByRole("heading", { name: app.t("invite.gone") })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem("qadha:invite"))).toContain("ABCD1234")
  })
})

test("back from sign-in, joins without asking again", async ({ app, page, supabase }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("qadha:invite", JSON.stringify({ code: "ABCD1234", at: Date.now() }))
    sessionStorage.setItem("seeded", "1")
  })
  await page.goto("/join/ABCD1234")
  await expect(page).toHaveURL(/\/habits\/group\/g1$/)
  await expect(page.getByRole("checkbox", { name: "Read Quran" })).toBeVisible()
  expect(supabase.tables.habit_group_members).toContainEqual(expect.objectContaining({ group_id: "g1", user_id: UID }))
  await page.getByRole("checkbox", { name: "Read Quran" }).click()
  await expect.poll(() => supabase.tables.habit_logs.length).toBe(1)
})

test("someone signed in chooses their name and joins", async ({ app, page, supabase }) => {
  await page.goto("/join/ABCD1234")
  await expect(app.button("habits.joinGroup")).toBeDisabled()
  await page.getByLabel(app.t("habits.myName")).fill("Dito")
  await app.button("habits.joinGroup").click()
  await expect(page).toHaveURL(/\/habits\/group\/g1$/)
  expect(supabase.tables.habit_group_members).toContainEqual({ group_id: "g1", user_id: UID, name: "Dito" })
})
