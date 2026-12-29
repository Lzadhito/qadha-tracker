import { readFile } from "node:fs/promises"
import { expect, SESSION_KEY, test } from "./app"
import { SESSION, UID } from "./supabase-stub"

const hash = `#access_token=${SESSION.access_token}&refresh_token=refresh&expires_in=3600&expires_at=${SESSION.expires_at}&token_type=bearer`

test.describe("signed out", () => {
  test.use({ signedIn: false })

  test("protected pages lead to sign-in, which goes to Google", async ({ app, page }) => {
    for (const path of ["/", "/welcome", "/log", "/history", "/settings/data", "/onboarding/basics", "/auth/sign-up"]) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/auth\/sign-in$/)
    }
    // Google is the only way in.
    await expect(page.getByRole("textbox")).toHaveCount(0)
    const authorize = page.waitForRequest("**/auth/v1/authorize?*")
    await app.button("auth.continueGoogle").click()
    const params = new URL((await authorize).url()).searchParams
    expect(params.get("provider")).toBe("google")
    expect(params.get("redirect_to")).toMatch(/\/auth\/callback$/)
  })

  test("a Google sign-in lets in a returning user", async ({ app, page, supabase, lang }) => {
    supabase.tables.profiles.push({ user_id: UID, locale: lang, onboarded_at: "2026-01-01T00:00:00Z" })
    await page.goto(`/auth/callback${hash}`)
    await expect(app.heading("habits.title")).toBeVisible()
  })

  test("a Google sign-in takes a new user to the welcome screen", async ({ app, page, supabase }) => {
    await page.goto(`/auth/callback${hash}`)
    await expect(app.heading("welcome.title")).toBeVisible()
    expect(supabase.tables.profiles).toHaveLength(1)
  })

  test("a sign-in code is exchanged for a session", async ({ app, page, supabase, lang }) => {
    supabase.tables.profiles.push({ user_id: UID, locale: lang, onboarded_at: "2026-01-01T00:00:00Z" })
    await page.addInitScript((key) => localStorage.setItem(`${key}-code-verifier`, JSON.stringify("verifier")), SESSION_KEY)
    await page.goto("/auth/callback?code=abc")
    await expect(app.heading("habits.title")).toBeVisible()
  })
})

test("an onboarded user cannot reopen onboarding", async ({ app, page }) => {
  await page.goto("/onboarding/review")
  await expect(app.homeTitle()).toBeVisible()
})

test("an onboarded user on a new device is not sent to onboarding by a failed check", async ({ app, page, supabase }) => {
  supabase.offline = true
  await page.goto("/")
  // Supabase's client retries for a few seconds first.
  await expect(page.getByText(app.t("common.loadFailed"))).toBeVisible({ timeout: 15_000 })
  supabase.offline = false
  await app.button("common.retry").click()
  await expect(app.heading("habits.title")).toBeVisible()
})

test("changes the language and name in settings", async ({ app, page, supabase, lang }) => {
  await page.goto("/settings")
  await app.field("settings.displayName").fill("Budi")
  await app.choose("settings.language", lang === "en" ? "Bahasa Indonesia" : "English")
  await app.button("settings.saveProfile").click()
  const other = lang === "en" ? { title: "Pengaturan", saved: "Profil" } : { title: "Settings", saved: "Profile" }
  await expect(page.getByRole("heading", { name: other.title, exact: true })).toBeVisible()
  expect(supabase.tables.profiles[0].locale).toBe(lang === "en" ? "id" : "en")
  await page.reload()
  await expect(page.getByRole("heading", { name: other.title, exact: true })).toBeVisible()
  await expect(page.locator("input").first()).toHaveValue("Budi")
})

test("exports the data as JSON", async ({ app, page, supabase }) => {
  supabase.tables.habits.push({ id: "h1", user_id: UID, name: "Read" }, { id: "h2", user_id: "other", name: "Theirs" })
  // More than one page of rows
  for (let i = 0; i < 1001; i++) supabase.tables.habit_logs.push({ habit_id: "h1", user_id: UID, day: `d${i}`, value: 1 })
  await page.goto("/settings/data")
  const download = page.waitForEvent("download")
  await app.button("data.export").click()
  const file = await download
  expect(file.suggestedFilename()).toBe("istiqamah-export-2026-03-12.json")
  const data = JSON.parse(await readFile(await file.path(), "utf8"))
  expect(data.prayer_ledger).toHaveLength(5)
  expect(data.fasting_ledger).toHaveLength(1)
  expect(data.profile.user_id).toBe(UID)
  expect(data.habits.map((h: { name: string }) => h.name)).toEqual(["Read"])
  expect(data.habit_logs).toHaveLength(1001)
})

test("deletes the account", async ({ app, page, supabase }) => {
  await page.goto("/settings/data")
  await app.button("data.deleteAccount").click()
  const dialog = page.getByRole("alertdialog", { name: app.t("data.deleteConfirm") })
  await dialog.getByRole("button", { name: app.t("common.cancel") }).click()
  await expect(dialog).toBeHidden()
  await expect(app.button("data.deleteAccount")).toBeFocused()
  expect(supabase.calls).not.toContain("POST /rest/v1/rpc/delete_account")
  await app.button("data.deleteAccount").click()
  await dialog.getByRole("button", { name: app.t("data.deleteEverything") }).click()
  await expect(page).toHaveURL(/\/auth\/sign-in$/)
  expect(supabase.calls).toContain("POST /rest/v1/rpc/delete_account")
})

test("signs out and clears the cached counts", async ({ app, page }) => {
  await app.openHome()
  await app.expectRemaining("subuh", 10)
  await page.getByRole("link", { name: app.t("nav.settings") }).click()
  await app.button("settings.signOut").click()
  await expect(page).toHaveURL(/\/auth\/sign-in$/)
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys.filter((k) => k.startsWith("qadha:cache:") || k === "sb-stub-auth-token")).toEqual([])
  await page.goto("/log")
  await expect(page).toHaveURL(/\/auth\/sign-in$/)
})

test("the export has the reflections, and works before their table exists", async ({ app, page, supabase }) => {
  supabase.tables.habit_reflections.push({ habit_id: "h1", user_id: UID, day: "2026-03-11", body: "Patience" })
  const exported = async () => {
    const download = page.waitForEvent("download")
    await app.button("data.export").click()
    return JSON.parse(await readFile(await (await download).path(), "utf8"))
  }
  await page.goto("/settings/data")
  expect((await exported()).habit_reflections).toMatchObject([{ body: "Patience" }])
  supabase.noReflections = true
  expect((await exported()).habit_reflections).toEqual([])
})
