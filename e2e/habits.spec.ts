import type { Page } from "@playwright/test"
import { expect, test, type App } from "./app"
import { UID } from "./supabase-stub"

// Thursday
const TODAY = "2026-03-12"
const THURSDAY = 4

const habit = (id: string, name: string, more: Record<string, unknown> = {}) => ({
  id, user_id: UID, name, kind: "check", target: null, since: null, weekdays: [], group_id: null, details: {}, created_at: "2026-03-01T00:00:00Z", ...more,
})
const group = { id: "g1", name: "Family", invite_code: "ABCD1234", created_by: "spouse", created_at: "2026-03-01T00:00:00Z" }

const box = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true })

async function startNew(app: App, page: Page, name: string, kind: string) {
  await page.getByRole("link", { name: app.t("habits.add") }).click()
  await app.button(`habits.kind.${kind}`).click()
  await page.getByRole("textbox", { name: app.t("habits.name") }).fill(name)
}

test("adds the prayer checklist from a suggestion and ticks its items", async ({ app, page, supabase }) => {
  await app.openHome()
  await page.getByRole("link", { name: app.t("common.back") }).click()
  await expect(page.getByText(app.t("habits.empty"))).toBeVisible()

  await page.getByRole("link", { name: app.t("habits.add") }).click()
  // Only the kinds at first; suggestions come after one is chosen
  await expect(app.button("habits.presets.prayer")).toHaveCount(0)
  await expect(app.button("habits.kind.count")).toHaveCount(0)
  await app.button("habits.kind.check").click()
  await expect(app.button("habits.presets.late")).toHaveCount(0)
  await expect(app.button("habits.save")).toBeDisabled()
  await app.button("habits.presets.prayer").click()
  // The preview is the real card, and trying it saves nothing
  await expect(page.getByText(app.t("habits.outOf", { done: 0, of: 5 }))).toBeVisible()
  await app.button("prayers.subuh").click()
  await expect(page.getByText(app.t("habits.outOf", { done: 1, of: 5 }))).toBeVisible()
  await app.button("habits.save").click()

  await expect(page.getByText(app.t("habits.outOf", { done: 0, of: 5 }))).toBeVisible()
  await app.button("prayers.subuh").click()
  await app.button("prayers.isya").click()
  await expect(page.getByText(app.t("habits.outOf", { done: 2, of: 5 }))).toBeVisible()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ day: TODAY, value: 0b10001 }])
  expect(supabase.tables.habits).toMatchObject([{ kind: "check", details: { items: expect.arrayContaining([app.t("prayers.subuh")]) } }])
})

test("a habit has its own days, and the phone's back button keeps what was typed", async ({ app, page, supabase }) => {
  await page.goto("/habits")
  await startNew(app, page, "Arabic", "check")
  await page.goBack()
  await app.button("habits.kind.check").click()
  await expect(page.getByRole("textbox", { name: app.t("habits.name") })).toHaveValue("Arabic")

  const sunday = app.lang === "id" ? "Minggu" : "Sunday"
  await page.getByRole("button", { name: sunday, exact: true }).click()
  await app.button("habits.save").click()
  await box(page, "Arabic").click()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ day: TODAY, value: 1 }])
  expect(supabase.tables.habits).toMatchObject([{ weekdays: [1, 2, 3, 4, 5, 6] }])
})

test("each weekday has its own chore, and the schedule can be changed", async ({ app, page, supabase }) => {
  const [thursday, friday] = app.lang === "id" ? ["Kamis", "Jumat"] : ["Thursday", "Friday"]
  await page.goto("/habits")
  await startNew(app, page, "House", "tasks")
  await expect(app.button("habits.saveSchedule")).toBeDisabled()
  await page.getByLabel(app.t("habits.choreFor", { day: thursday }), { exact: true }).fill("Bathroom")
  await page.getByLabel(app.t("habits.choreFor", { day: friday }), { exact: true }).fill("Backyard")
  await app.button("habits.saveSchedule").click()
  await expect(page.getByText("Backyard")).toHaveCount(0)
  await box(page, "Bathroom").click()
  await expect(box(page, "Bathroom")).toBeChecked()

  await page.getByRole("link", { name: app.t("habits.schedule") }).click()
  await page.getByLabel(app.t("habits.choreFor", { day: thursday }), { exact: true }).fill("")
  await app.button("habits.saveSchedule").click()
  await expect(page.getByText(app.t("habits.dayOffToday"))).toBeVisible()
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ weekdays: [5], details: { chores: { 5: "Backyard" } } }])
})

test("starts a free-from habit again, and takes it back", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("q", "Smoking", { kind: "quit", since: "2026-02-17" }))
  await page.goto("/habits")
  await expect(page.getByText("23", { exact: true })).toBeVisible()
  await app.button("habits.startAgain").click()
  await expect(page.getByText("0", { exact: true })).toBeVisible()
  await app.button("common.undo").click()
  await expect(page.getByText("23", { exact: true })).toBeVisible()
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ since: "2026-02-17" }])
})

test("removing a habit asks first", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "Old habit"))
  await page.goto("/habits")
  await page.getByRole("button", { name: "Old habit" }).click()
  await app.button("habits.remove").click()
  await expect(page.getByRole("alertdialog")).toBeVisible()
  await page.getByRole("alertdialog").getByRole("button", { name: app.t("habits.remove") }).click()
  await expect(page.getByText(app.t("habits.empty"))).toBeVisible()
  await expect.poll(() => supabase.tables.habits).toHaveLength(0)
})

test("keeps habits and marks made offline, then uploads them", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "Old habit"))
  await page.goto("/habits")
  await expect(page.getByRole("heading", { name: "Old habit" })).toBeVisible()
  // The form is its own file; visiting it once loads it
  await page.getByRole("link", { name: app.t("habits.add") }).click()
  await app.button("common.back").click()

  supabase.offline = true
  await box(page, "Old habit").click()
  await startNew(app, page, "Made offline", "check")
  await app.button("habits.save").click()
  await expect(page.getByRole("heading", { name: "Made offline" })).toBeVisible()

  supabase.offline = false
  await page.reload()
  await expect.poll(() => supabase.tables.habits.map((h) => h.name)).toEqual(["Old habit", "Made offline"])
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ habit_id: "h1", day: TODAY, value: 1 }])
  await expect(page.getByRole("heading", { name: "Made offline" })).toBeVisible()
  await expect(box(page, "Old habit")).toBeChecked()
})

test("keeps habits while the database refuses the app, then uploads them", async ({ app, page, supabase }) => {
  supabase.habitsDenied = true
  await page.goto("/habits")
  await startNew(app, page, "Early habit", "check")
  await app.button("habits.save").click()
  await expect.poll(() => supabase.calls).toContain("POST /rest/v1/habits")
  await box(page, "Early habit").click()

  supabase.habitsDenied = false
  await page.reload()
  await expect.poll(() => supabase.tables.habits.map((h) => h.name)).toEqual(["Early habit"])
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ day: TODAY, value: 1 }])
  await expect(box(page, "Early habit")).toBeChecked()
})

test("uploads a copy that an older version wrongly took as uploaded", async ({ app, page, supabase }) => {
  await app.openHome()
  await page.evaluate(
    ([uid, day]) =>
      localStorage.setItem(
        "qadha:habits:v1",
        JSON.stringify({ uid, habits: [{ id: "x", name: "Not lost", kind: "check" }], logs: { [day]: { x: 1 } }, pending: {} })
      ),
    [UID, TODAY]
  )
  await page.goto("/habits")
  await expect.poll(() => supabase.tables.habits.map((h) => h.name)).toEqual(["Not lost"])
  await expect(box(page, "Not lost")).toBeChecked()
})

test("a change here does not erase what another phone saved", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "First"))
  await page.goto("/habits")
  await expect(page.getByRole("heading", { name: "First" })).toBeVisible()

  // Meanwhile on another phone
  supabase.tables.habits.push(habit("h2", "Second"))
  supabase.tables.habit_logs.push({ habit_id: "h1", user_id: UID, day: "2026-03-11", value: 1 })
  await box(page, "First").click()

  await expect(page.getByRole("heading", { name: "Second" })).toBeVisible()
  await page.getByRole("button", { name: "First" }).click()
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
  supabase.hiddenGroups = [group]
  supabase.hiddenMembers = [{ group_id: "g1", user_id: "spouse", name: "Aisyah" }]
  supabase.hiddenHabits = [habit("s1", "Read together", { user_id: "spouse", group_id: "g1" })]
  await page.goto("/habits")
  await app.button("habits.together").click()
  await page.getByLabel(app.t("habits.myName")).fill("Dito")
  const code = page.getByLabel(app.t("habits.inviteCode"))

  await code.fill("WRONG")
  await app.button("habits.joinGroup").click()
  await expect(page.getByText(app.t("habits.groupFailed"))).toBeVisible()

  await code.fill("abcd1234")
  await app.button("habits.joinGroup").click()
  await expect(page.getByRole("link", { name: "Family" })).toBeVisible()
  expect(supabase.tables.habit_group_members).toContainEqual({ group_id: "g1", user_id: UID, name: "Dito" })

  await box(page, "Read together").click()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ habit_id: "s1", user_id: UID, value: 1 }])
  await page.getByRole("button", { name: "Read together" }).click()
  await expect(page.getByText(app.t("habits.sharedBy", { group: "Family" }))).toBeVisible()
  await expect(app.button("habits.remove")).toHaveCount(0)
  expect(supabase.tables.habits).toMatchObject([{ id: "s1", user_id: "spouse" }])
})

test("shares a habit that each member does themselves", async ({ app, page, supabase }) => {
  supabase.tables.habit_groups.push(group)
  supabase.tables.habit_group_members.push(
    { group_id: "g1", user_id: "spouse", name: "Aisyah" },
    { group_id: "g1", user_id: UID, name: "Dito" }
  )
  await page.goto("/habits")
  await expect(page.getByRole("link", { name: "Family" })).toBeVisible()
  await page.getByRole("link", { name: app.t("habits.add") }).click()
  await app.button("habits.kind.check").click()
  await app.button("habits.presets.quran").click()
  await page.getByRole("button", { name: app.t("habits.withWhom") }).click()
  await page.getByRole("button", { name: "Family" }).click()
  await expect(app.button("habits.each")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText(app.t("habits.othersSee", { names: "Aisyah" }))).toBeVisible()
  await app.button("habits.save").click()

  const name = app.t("habits.presets.quran")
  await box(page, name).click()
  await app.button("habits.reflectSkip").click()
  await expect.poll(() => supabase.tables.habit_member_logs).toMatchObject([{ user_id: UID, day: TODAY, value: 1 }])
  expect(supabase.tables.habit_logs).toHaveLength(0)
  const [{ id }] = supabase.tables.habits
  expect(supabase.tables.habits).toMatchObject([{ group_id: "g1", details: { each: true } }])

  supabase.tables.habit_member_logs.push({ habit_id: id, user_id: "spouse", day: TODAY, value: 1 })
  await page.getByRole("link", { name: "Family" }).click()
  await expect(page.getByRole("listitem").filter({ hasText: "Aisyah" })).toContainText("1/1")
  await expect(page.getByRole("listitem").filter({ hasText: app.t("habits.you") })).toContainText("1/1")
})

test("a group's chores show who does them, and only today's can be ticked", async ({ app, page, supabase }) => {
  supabase.tables.habit_groups.push(group)
  supabase.tables.habit_group_members.push({ group_id: "g1", user_id: "spouse", name: "Aisyah" }, { group_id: "g1", user_id: UID, name: "Dito" })
  supabase.tables.habits.push(
    habit("t1", "House", {
      kind: "tasks", user_id: "spouse", group_id: "g1", weekdays: [1, THURSDAY],
      details: { chores: { 1: "Backyard", [THURSDAY]: "Bathroom" }, who: { [THURSDAY]: "spouse" } },
    })
  )
  await page.goto("/habits")
  await page.getByRole("link", { name: "Family" }).click()
  await expect(page.getByRole("listitem").filter({ hasText: "Bathroom" })).toContainText("Aisyah")
  await expect(box(page, "Backyard")).toBeDisabled()
  await box(page, "Bathroom").click()
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ habit_id: "t1", user_id: UID, day: TODAY, value: 1 }])

  await app.button("habits.invite").click()
  await expect(page.getByText("ABCD1234")).toBeVisible()
})

async function openEdit(app: App, page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click()
  await page.getByRole("link", { name: app.t("habits.edit") }).click()
  await expect(page.getByRole("heading", { name: app.t("habits.edit"), level: 1 })).toBeVisible()
  await expect(page.getByRole("textbox", { name: app.t("habits.name") })).toHaveValue(name)
}

test("edits a count's name, target and unit, and keeps the streak", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "Read", { kind: "count", target: 2, details: { unit: "pages" } }))
  supabase.tables.habit_logs.push({ habit_id: "h1", user_id: UID, day: "2026-03-11", value: 2 })
  await page.goto("/habits")
  await openEdit(app, page, "Read")

  const name = page.getByRole("textbox", { name: app.t("habits.name") })
  await name.fill("")
  await expect(app.button("habits.save")).toBeDisabled()
  await name.fill("Read a book")
  await page.getByLabel(app.t("habits.target"), { exact: true }).fill("5")
  await app.button("habits.save").click()

  await expect(page.getByText(app.t("habits.of", { target: 5, unit: "pages" }))).toBeVisible()
  await expect.poll(() => supabase.tables.habits).toMatchObject([
    { id: "h1", name: "Read a book", target: 5, details: { unit: "pages", past: [{ until: TODAY, target: 2 }] } },
  ])
  await page.getByRole("button", { name: "Read a book", exact: true }).click()
  await expect(page.getByText(app.t("habits.streak", { count: 1 }))).toBeVisible()
})

test("edits a checklist's items without moving the marks", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("h1", "Dhikr", { details: { items: ["One", "Two", "Three"] } }))
  supabase.tables.habit_logs.push({ habit_id: "h1", user_id: UID, day: TODAY, value: 0b110 })
  await page.goto("/habits")
  await openEdit(app, page, "Dhikr")
  await app.button("habits.removeItem", { name: "One" }).click()
  await page.getByLabel(app.t("habits.itemN", { n: 1 }), { exact: true }).fill("Second")
  await page.getByRole("button", { name: app.t("habits.addItem") }).click()
  await page.getByLabel(app.t("habits.itemN", { n: 3 }), { exact: true }).fill("Four")
  await app.button("habits.save").click()

  const item = (name: string) => page.getByRole("button", { name, exact: true })
  await expect(item("Second")).toHaveAttribute("aria-pressed", "true")
  await expect(item("Three")).toHaveAttribute("aria-pressed", "true")
  await expect(item("Four")).toHaveAttribute("aria-pressed", "false")
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ details: { items: ["Second", "Three", "Four"], bits: [1, 2, 3] } }])

  await page.reload()
  await expect(item("Three")).toHaveAttribute("aria-pressed", "true")
  await expect(item("Four")).toHaveAttribute("aria-pressed", "false")
})

test("shares an existing habit with a group and keeps today's mark", async ({ app, page, supabase }) => {
  supabase.tables.habit_groups.push(group)
  supabase.tables.habit_group_members.push({ group_id: "g1", user_id: "spouse", name: "Aisyah" }, { group_id: "g1", user_id: UID, name: "Dito" })
  supabase.tables.habits.push(habit("h1", "Read"))
  supabase.tables.habit_logs.push(...["2026-03-11", TODAY].map((day) => ({ habit_id: "h1", user_id: UID, day, value: 1 })))
  await page.goto("/habits")
  await openEdit(app, page, "Read")
  await page.getByRole("button", { name: app.t("habits.withWhom") }).click()
  await page.getByRole("button", { name: "Family" }).click()
  await app.button("habits.save").click()

  await expect.poll(() => supabase.tables.habit_member_logs).toMatchObject([{ habit_id: "h1", user_id: UID, day: TODAY, value: 1 }])
  expect(supabase.tables.habits).toMatchObject([{ group_id: "g1", details: { each: true } }])
  await page.reload()
  await expect(box(page, "Read")).toBeChecked()
  await page.getByRole("button", { name: "Read", exact: true }).click()
  await expect(page.getByText(app.t("habits.streak", { count: 2 }))).toBeVisible()
})

test("only the member who made a shared habit can edit it", async ({ app, page, supabase }) => {
  supabase.tables.habits.push(habit("s1", "Theirs", { user_id: "spouse", group_id: "g1" }))
  await page.goto("/habits")
  await page.getByRole("button", { name: "Theirs", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(page.getByRole("link", { name: app.t("habits.edit") })).toHaveCount(0)
  await page.goto("/habits/s1/edit")
  await expect(page.getByRole("textbox")).toHaveCount(0)
})

test("a linked habit is ticked by the other app only", async ({ app, page, context, supabase }) => {
  const asked: string[] = []
  let done = false
  supabase.tables.habit_imports.push({ user_id: UID, link: "nafahat" })
  await context.route("https://nafahat.lzadhito.com/api/istiqamah**", (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization" }
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers })
    asked.push(route.request().headers().authorization)
    return route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify({ arabic: [], sirah: done ? [TODAY] : [] }) })
  })
  await page.goto("/habits")
  await page.getByRole("link", { name: app.t("habits.add") }).click()
  await app.button("habits.kind.check").click()
  await app.button("habits.presets.nafahat").click()
  await expect(page.getByText(app.t("habits.linked", { app: "Nafahat" }))).toBeVisible()
  await app.button("habits.save").click()
  await expect(page.getByRole("link", { name: app.t("habits.activity.mufradat") })).toHaveAttribute("href", /nafahat\.lzadhito\.com\/#\/kata/)
  await expect(page.getByRole("link", { name: app.t("habits.activity.sirah") })).toHaveAttribute("href", /nafahat\.lzadhito\.com\/#\/sirah/)

  const name = app.t("habits.presets.nafahat")
  await expect(box(page, name)).toBeDisabled()
  await box(page, name).click({ force: true })
  await expect(box(page, name)).not.toBeChecked()
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ details: { link: "nafahat" } }])

  done = true
  await page.reload()
  await expect(box(page, name)).toBeChecked()
  await expect(box(page, name)).toBeDisabled()
  expect(asked[0]).toMatch(/^Bearer /)
  await expect.poll(() => supabase.tables.habit_logs).toMatchObject([{ day: TODAY, value: 1 }])
})

test("the workout habit asks Side Quest", async ({ app, page, context, supabase }) => {
  await context.route("https://sidequest.stub/**", (route) =>
    route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization" }, contentType: "application/json", body: JSON.stringify({ workout: [TODAY] }) })
  )
  supabase.tables.habits.push(habit("w", "Lift", { details: { link: "workout" } }))
  await page.goto("/habits")
  await expect(box(page, "Lift")).toBeChecked()
})

test("a Side Quest user's past workouts come along on the first visit, and a removed habit stays away", async ({ app, page, context, supabase }) => {
  const asked: string[] = []
  // Wednesday is one of its days, Tuesday and today (Thursday) are days off.
  const days = ["2025-11-03", "2026-03-10", "2026-03-11", TODAY]
  await context.route("https://sidequest.stub/**", (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization" }
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers })
    asked.push(new URL(route.request().url()).search)
    return route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify({ workout: days }) })
  })
  const name = app.t("habits.presets.workout")
  await page.goto("/habits")
  await expect(page.getByText(app.t("habits.broughtIn", { name }))).toBeVisible()
  await expect(box(page, name)).toBeChecked()
  await expect.poll(() => supabase.tables.habit_imports.map((row) => row.link)).toEqual(["qadha", "workout"])
  expect(supabase.tables.habits).toMatchObject([{ name, weekdays: [1, 3, 5], details: { link: "workout" } }])
  expect(supabase.tables.habit_logs.map((log) => log.day).sort()).toEqual(days)
  expect(asked).toEqual([""])

  await page.reload()
  await expect.poll(() => asked.length).toBe(2)
  expect(asked[1]).toBe("?since=2026-02-26")

  // Removed on another device
  supabase.tables.habits = []
  supabase.tables.habit_logs = []
  await page.reload()
  await expect(page.getByText(app.t("habits.empty"))).toBeVisible()
  await page.waitForLoadState("networkidle")
  await expect(box(page, name)).toHaveCount(0)
  expect(supabase.tables.habits).toEqual([])
})

test("a Nafahat user's words and sirah come along as one habit", async ({ app, page, context, supabase }) => {
  const asked: string[] = []
  const answer: { arabic: string[]; sirah: string[] } = { arabic: ["2025-03-02", "2026-03-11", TODAY], sirah: ["2025-04-01", TODAY] }
  await context.route("https://nafahat.lzadhito.com/api/istiqamah**", (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization" }
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers })
    asked.push(new URL(route.request().url()).search)
    return route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify(answer) })
  })
  const name = app.t("habits.presets.nafahat")
  await page.goto("/habits")
  await expect(page.getByText(app.t("habits.broughtIn", { name }))).toBeVisible()
  await expect(box(page, name)).toBeChecked()
  await expect.poll(() => supabase.tables.habit_imports.map((row) => row.link)).toEqual(["qadha", "nafahat"])
  expect(supabase.tables.habits).toMatchObject([{ name, details: { link: "nafahat" } }])
  expect(supabase.tables.habit_logs.map((log) => log.day).sort()).toEqual(["2025-03-02", "2025-04-01", "2026-03-11", TODAY])
  expect(asked).toEqual([""])

  await page.reload()
  await expect.poll(() => asked).toEqual(["", "?since=2026-02-26"])
})

test("the app cards add their habit and go away once it is there", async ({ app, page, supabase }) => {
  await page.goto("/settings")
  const apps = page.getByRole("region", { name: app.t("habits.apps.more") })
  await expect(apps.getByRole("link", { name: "Side Quest" })).toHaveAttribute("href", "https://sidequest.lzadhito.com/login")
  await expect(apps.getByRole("link", { name: "Nafahat" })).toHaveAttribute("href", "https://nafahat.lzadhito.com/")

  await page.goto("/habits/new")
  const card = (link: string) => page.getByRole("button", { name: app.t(`habits.apps.${link}.habitText`) })
  await expect(card("nafahat")).toContainText(app.t("habits.apps.nafahat.habit"))
  await card("workout").click()
  await expect(page.getByText(app.t("habits.linked", { app: "Side Quest" }))).toBeVisible()
  // Nothing done there yet: the link leads to the sign-in
  await expect(page.getByRole("link", { name: app.t("habits.openApp", { app: "Side Quest" }) })).toHaveAttribute("href", /\/login$/)
  await app.button("habits.save").click()
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ kind: "check", details: { link: "workout" } }])

  await page.getByRole("link", { name: app.t("habits.add") }).click()
  await expect(card("nafahat")).toBeVisible()
  await expect(card("workout")).toHaveCount(0)
  await page.goto("/settings")
  await expect(apps.getByRole("link", { name: "Nafahat" })).toBeVisible()
  await expect(apps.getByRole("link", { name: "Side Quest" })).toHaveCount(0)
})

test("a note to yourself waits until the habit was kept up for a month", async ({ app, page, supabase }) => {
  const words = "The hardest part is behind us."
  await page.goto("/habits")
  await startNew(app, page, "Read", "check")
  const field = page.getByRole("textbox", { name: app.t("habits.note") })
  await expect(field).toHaveAttribute("placeholder", app.t("habits.notePlaceholder"))
  await field.fill(words)
  await app.button("habits.save").click()
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ details: { note: words } }])
  await expect(page.getByText(words)).toHaveCount(0)

  // The 29 days before today were done; today makes 30
  const habit_id = supabase.tables.habits[0].id
  for (let i = 1; i < 30; i++) {
    const day = new Date(Date.parse(TODAY) - i * 86_400_000).toISOString().slice(0, 10)
    supabase.tables.habit_logs.push({ habit_id, user_id: UID, day, value: 1 })
  }
  await page.reload()
  await expect(box(page, "Read")).toBeVisible()
  await expect(page.getByText(words)).toHaveCount(0)
  await box(page, "Read").click()
  await expect(page.getByRole("heading", { name: app.t("habits.noteEarned", { name: "Read" }) })).toBeVisible()
  await expect(page.getByText(words)).toBeVisible()

  await app.button("habits.noteRead").click()
  await expect(page.getByText(words)).toHaveCount(0)
  await expect.poll(() => supabase.tables.habits).toMatchObject([{ details: { note: words, noteSeen: true } }])
  await page.getByRole("button", { name: "Read", exact: true }).click()
  await expect(page.getByRole("dialog").getByText(words)).toBeVisible()
})

test("asks what was learned when a reading habit is done, and keeps the answer", async ({ app, page, supabase }) => {
  await page.goto("/habits")
  await page.getByRole("link", { name: app.t("habits.add") }).click()
  await app.button("habits.kind.check").click()
  await app.button("habits.presets.book").click()
  await expect(box(page, app.t("habits.reflectAsk"))).toBeChecked()
  await app.button("habits.save").click()

  const name = app.t("habits.presets.book")
  const question = page.getByLabel(app.t("habits.reflectQuestion"))
  await expect(question).toHaveCount(0)
  await box(page, name).click()
  await question.fill("Small steps last")
  await app.button("habits.reflectSave").click()
  await expect(question).toHaveCount(0)
  await expect.poll(() => supabase.tables.habit_reflections).toMatchObject([{ user_id: UID, day: TODAY, body: "Small steps last" }])
  expect(supabase.tables.habits).toMatchObject([{ details: { reflect: true } }])

  await page.reload()
  await page.getByRole("button", { name, exact: true }).click()
  await expect(page.getByText("Small steps last")).toBeVisible()
  await app.button("habits.reflectEdit").click()
  await expect(question).toHaveValue("Small steps last")
})

test("skipping the question keeps the tick, and an answer waits while its table is missing", async ({ app, page, supabase }) => {
  supabase.noReflections = true
  supabase.tables.habits.push(habit("h1", "Sirah", { details: { reflect: true } }), habit("h2", "Water"))
  await page.goto("/habits")
  await box(page, "Water").click()
  await box(page, "Sirah").click()
  await app.button("habits.reflectSkip").click()
  await expect(box(page, "Sirah")).toBeChecked()
  await expect.poll(() => supabase.tables.habit_logs).toHaveLength(2)

  await box(page, "Sirah").click()
  await box(page, "Sirah").click()
  await page.getByLabel(app.t("habits.reflectQuestion")).fill("Patience")
  await app.button("habits.reflectSave").click()
  await expect.poll(() => supabase.calls).toContain("POST /rest/v1/habit_reflections")
  expect(supabase.tables.habit_reflections).toEqual([])

  supabase.noReflections = false
  await page.reload()
  await expect.poll(() => supabase.tables.habit_reflections).toMatchObject([{ habit_id: "h1", body: "Patience" }])
})

test("several notes are paged, by swiping or by the dots", async ({ app, page, supabase }) => {
  for (const [id, name, note] of [["h1", "Read", "First words"], ["h2", "Walk", "Second words"]]) {
    supabase.tables.habits.push(habit(id, name, { details: { note } }))
    for (let i = 0; i < 30; i++) {
      const day = new Date(Date.parse(TODAY) - i * 86_400_000).toISOString().slice(0, 10)
      supabase.tables.habit_logs.push({ habit_id: id, user_id: UID, day, value: 1 })
    }
  }
  await page.goto("/habits")
  const [first, second] = [page.getByText("First words"), page.getByText("Second words")]
  const dot = (n: number) => app.button("habits.notePage", { n, total: 2 })
  await expect(first).toBeInViewport()
  await expect(second).not.toBeInViewport()
  await expect(dot(1)).toHaveAttribute("aria-current", "true")

  await dot(2).click()
  await expect(second).toBeInViewport()
  await expect(first).not.toBeInViewport()
  await expect(dot(2)).toHaveAttribute("aria-current", "true")

  // A sideways swipe goes back
  await second.hover()
  await page.mouse.wheel(-400, 0)
  await expect(first).toBeInViewport()
  await expect(dot(1)).toHaveAttribute("aria-current", "true")

  await page.getByRole("button", { name: app.t("habits.noteRead") }).first().click()
  await expect(first).toHaveCount(0)
  await expect(second).toBeInViewport()
  await expect(dot(1)).toHaveCount(0)
})

test("leaves a group, keeping your own habits", async ({ app, page, supabase }) => {
  supabase.tables.habit_groups.push(group)
  supabase.tables.habit_group_members.push(
    { group_id: "g1", user_id: "spouse", name: "Aisyah" },
    { group_id: "g1", user_id: UID, name: "Dito" }
  )
  supabase.tables.habits.push(habit("m1", "My reading", { group_id: "g1" }), habit("s1", "Her reading", { user_id: "spouse", group_id: "g1" }))
  await page.goto("/habits")
  await page.getByRole("link", { name: "Family" }).click()
  await app.button("habits.members").click()
  // Only the creator removes people or changes the code
  await expect(app.button("common.remove")).toHaveCount(0)
  await expect(app.button("habits.newCode")).toHaveCount(0)
  await app.button("habits.leave").click()
  await page.getByRole("alertdialog").getByRole("button", { name: app.t("habits.leave") }).click()

  await expect(page).toHaveURL(/\/habits$/)
  await expect(page.getByRole("link", { name: "Family" })).toHaveCount(0)
  await expect(box(page, "My reading")).toBeVisible()
  await expect(box(page, "Her reading")).toHaveCount(0)
})

test("shows who is done on the daily list, and the days done together", async ({ app, page, supabase }) => {
  supabase.tables.habit_groups.push(group)
  supabase.tables.habit_group_members.push(
    { group_id: "g1", user_id: "spouse", name: "Aisyah" },
    { group_id: "g1", user_id: UID, name: "Dito" }
  )
  supabase.tables.habits.push(habit("m1", "Read together", { group_id: "g1", details: { each: true } }))
  const yesterday = "2026-03-11"
  supabase.tables.habit_member_logs.push(
    { habit_id: "m1", user_id: "spouse", day: yesterday, value: 1 },
    { habit_id: "m1", user_id: UID, day: yesterday, value: 1 },
    { habit_id: "m1", user_id: "spouse", day: TODAY, value: 1 }
  )
  await page.goto("/habits")
  await expect(page.getByText(app.t("habits.friendDone", { name: "Aisyah" }))).toBeVisible()
  const month = app.lang === "id" ? "Maret" : "March"
  await page.getByRole("link", { name: "Family" }).click()
  await expect(page.getByText(app.t("habits.daysTogether", { count: 1, month }))).toBeVisible()
  await box(page, "Read together").or(page.getByRole("heading", { name: "Read together" })).first().waitFor()
})

test("cheers a friend who is done, once, and shows a cheer received", async ({ app, page, supabase }) => {
  supabase.tables.habit_groups.push(group)
  supabase.tables.habit_group_members.push(
    { group_id: "g1", user_id: "spouse", name: "Aisyah" },
    { group_id: "g1", user_id: UID, name: "Dito" }
  )
  supabase.tables.habits.push(habit("m1", "Morning walk", { group_id: "g1", details: { each: true } }))
  supabase.tables.habit_member_logs.push({ habit_id: "m1", user_id: "spouse", day: TODAY, value: 1 })
  supabase.tables.habit_cheers.push({ habit_id: "m1", day: TODAY, from_user: "spouse", to_user: UID })
  await page.goto("/habits")
  const card = page.getByText(app.t("habits.cheered", { name: "Aisyah", habit: "Morning walk" }))
  await expect(card).toBeVisible()
  await app.button("common.close").click()
  await expect(card).toHaveCount(0)
  await page.reload()
  await expect(page.getByText(app.t("habits.friendDone", { name: "Aisyah" }))).toBeVisible()
  await expect(card).toHaveCount(0)

  await page.getByRole("link", { name: "Family" }).click()
  await app.button("habits.cheerName", { name: "Aisyah" }).click()
  await expect(app.button("habits.cheerName", { name: "Aisyah" })).toBeDisabled()
  await expect.poll(() => supabase.tables.habit_cheers.filter((c) => c.from_user === UID)).toMatchObject([{ habit_id: "m1", day: TODAY, to_user: "spouse" }])
})
