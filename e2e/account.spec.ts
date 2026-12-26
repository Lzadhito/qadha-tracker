import { readFile } from "node:fs/promises"
import { expect, SESSION_KEY, test } from "./app"
import { SESSION, UID } from "./supabase-stub"

const hash = `#access_token=${SESSION.access_token}&refresh_token=refresh&expires_in=3600&expires_at=${SESSION.expires_at}&token_type=bearer&type=magiclink`

test.describe("signed out", () => {
  test.use({ signedIn: false })

  test("protected pages lead to sign-in, which sends a magic link", async ({ app, page, supabase }) => {
    for (const path of ["/", "/log", "/history", "/settings/data", "/onboarding/basics", "/auth/sign-up"]) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/auth\/sign-in$/)
    }
    const send = app.button("auth.sendMagicLink")
    // Without an email the browser asks for one and nothing is sent.
    await send.click()
    await expect(page.getByLabel(app.t("auth.email"))).toBeFocused()
    expect(supabase.calls).not.toContain("POST /auth/v1/otp")
    await page.getByLabel(app.t("auth.email")).fill("test@example.com")
    await send.click()
    await expect(page.getByText(app.t("auth.checkEmail"))).toBeVisible()
    await expect(page.getByText("test@example.com")).toBeVisible()
    expect(supabase.calls).toContain("POST /auth/v1/otp")
    await app.button("auth.otherEmail").click()
    await expect(page.getByLabel(app.t("auth.email"))).toHaveValue("test@example.com")
  })

  test("a magic link signs in a returning user", async ({ app, page, supabase, lang }) => {
    supabase.tables.profiles.push({ user_id: UID, locale: lang, onboarded_at: "2026-01-01T00:00:00Z" })
    await page.goto(`/auth/callback${hash}`)
    await expect(app.homeTitle()).toBeVisible()
  })

  test("a magic link takes a new user to onboarding", async ({ app, page, supabase }) => {
    await page.goto(`/auth/callback${hash}`)
    await expect(app.heading("onboarding.basics.title")).toBeVisible()
    expect(supabase.tables.profiles).toHaveLength(1)
  })

  test("a sign-in code is exchanged for a session", async ({ app, page, supabase, lang }) => {
    supabase.tables.profiles.push({ user_id: UID, locale: lang, onboarded_at: "2026-01-01T00:00:00Z" })
    await page.addInitScript((key) => localStorage.setItem(`${key}-code-verifier`, JSON.stringify("verifier")), SESSION_KEY)
    await page.goto("/auth/callback?code=abc")
    await expect(app.homeTitle()).toBeVisible()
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
  await expect(app.homeTitle()).toBeVisible()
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

test("exports the data as JSON", async ({ app, page }) => {
  await page.goto("/settings/data")
  const download = page.waitForEvent("download")
  await app.button("data.export").click()
  const file = await download
  expect(file.suggestedFilename()).toBe("istiqamah-export-2026-03-12.json")
  const data = JSON.parse(await readFile(await file.path(), "utf8"))
  expect(data.prayer_ledger).toHaveLength(5)
  expect(data.fasting_ledger).toHaveLength(1)
  expect(data.profile.user_id).toBe(UID)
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
