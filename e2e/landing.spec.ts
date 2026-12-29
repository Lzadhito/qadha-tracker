import { expect, test } from "./app"

test("a signed-in user goes straight to the habits", async ({ app, page }) => {
  await page.goto("/")
  await expect(app.heading("habits.title")).toBeVisible()
  await expect(page).toHaveURL(/\/habits$/)
})

test.describe("signed out", () => {
  test.use({ signedIn: false })

  test("the landing page leads to sign-in", async ({ app, page }) => {
    await page.goto("/")
    await expect(app.heading("auth.subtitle")).toBeVisible()
    await expect(page.getByRole("contentinfo")).toContainText("Lzadhito™")
    await page.getByRole("link", { name: app.t("landing.start") }).first().click()
    await expect(page).toHaveURL(/\/auth\/sign-in$/)
    await expect(app.button("auth.continueGoogle")).toBeVisible()
  })

  test("the example habits can be tried, and nothing is kept", async ({ app, page }) => {
    await page.goto("/")
    const asr = page.getByRole("button", { name: app.prayerName("asar"), exact: true })
    await expect(asr).toHaveAttribute("aria-pressed", "false")
    await asr.click()
    await expect(asr).toHaveAttribute("aria-pressed", "true")
    await page.reload()
    await expect(asr).toHaveAttribute("aria-pressed", "false")
  })

  test("the language can be switched", async ({ page, lang }) => {
    await page.goto("/")
    await page.getByRole("button", { name: lang === "id" ? "English" : "Bahasa Indonesia" }).click()
    await expect(page.locator("html")).toHaveAttribute("lang", lang === "id" ? "en" : "id")
  })

  test("the page does not scroll sideways on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto("/")
    await expect(page.getByRole("contentinfo")).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  })
})
