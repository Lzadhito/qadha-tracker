import { expect, test } from "./app"
import { UID } from "./supabase-stub"

test.beforeEach(({ supabase }) => {
  // Signed in, but not onboarded yet.
  supabase.tables.profiles = [{ user_id: UID, locale: "en", onboarded_at: null }]
  supabase.tables.prayer_ledger = []
  supabase.tables.fasting_ledger = []
})

test("a man estimates by life phases", async ({ app, page, supabase }) => {
  await page.goto("/")
  // Qadha is one of the habits to pick, and is set up from its row.
  await expect(app.heading("welcome.title")).toBeVisible()
  await app.button("habits.presets.qadha").click()
  await app.button("welcome.start").click()
  await page.getByRole("link", { name: app.t("qadhaHabit.setUp") }).click()
  await expect(app.heading("qadhaIntro.title")).toBeVisible()
  await page.getByRole("link", { name: app.t("qadhaIntro.start") }).click()
  // Why it is owed comes before the questions
  await expect(app.heading("whyQadha.title")).toBeVisible()
  for (const madhhab of ["hanafi", "maliki", "shafii", "hanbali"]) await expect(app.heading(`whyQadha.${madhhab}.name`)).toBeVisible()
  await app.button("common.next").click()
  await expect(app.heading("onboarding.basics.title")).toBeVisible()
  await page.getByLabel(app.t("onboarding.basics.birthYear")).fill("2000")
  await app.button("common.next").click()

  await expect(app.heading("onboarding.baligh.title")).toBeVisible()
  await expect(app.field("onboarding.baligh.ageAtBaligh")).toHaveValue("15")
  await app.button("common.next").click()

  // 2015-2026, all missed: 12 years x 365 per prayer.
  await expect(app.heading("onboarding.prayers.title")).toBeVisible()
  await expect(page.getByText((4380 * 5).toLocaleString("en-US")).or(page.getByText((4380 * 5).toLocaleString("id-ID")))).toBeVisible()
  await app.field("phase.endYear").fill("2016")
  await app.button("onboarding.prayers.addPhase").click()
  await expect(app.button("common.remove")).toHaveCount(2)
  await app.choose("phase.pattern", app.t("phase.prayer.consistent")) // the last phase
  await app.button("common.next").click()

  await expect(app.heading("onboarding.fasting.title")).toBeVisible()
  await app.choose("phase.pattern", app.t("phase.fasting.custom"))
  await app.field("phase.daysMissed").fill("4")
  await app.button("common.next").click()

  await expect(app.heading("onboarding.review.title")).toBeVisible()
  await app.button("onboarding.review.confirm").click()
  await expect(app.homeTitle()).toBeVisible()

  const prayers = supabase.added("prayer_ledger", "baseline")
  expect(prayers.map((r) => [r.prayer, r.amount])).toEqual(
    ["subuh", "zuhur", "asar", "maghrib", "isya"].map((p) => [p, 730])
  )
  expect(supabase.added("fasting_ledger", "baseline").map((r) => r.amount)).toEqual([48])
  expect(supabase.tables.profiles[0].onboarded_at).toBeTruthy()
  const stored = await page.evaluate(() => ({ ...localStorage }))
  expect(stored).toMatchObject({ qadha_gender: "male", qadha_birth_year: "2000", qadha_baligh_age: "15" })
})

test("a woman gives exact counts and period details", async ({ app, page, supabase }) => {
  await page.goto("/onboarding/basics")
  await page.getByLabel(app.t("onboarding.basics.birthYear")).fill("2004")
  await page.getByRole("radio", { name: app.t("onboarding.basics.female") }).click()
  await app.button("common.next").click()

  await page.getByRole("radio", { name: app.t("onboarding.baligh.estimate") }).click()
  await app.field("onboarding.baligh.firstPeriodAge").fill("12")
  await expect(page.locator("strong", { hasText: "12" })).toBeVisible()
  await app.button("common.next").click()

  await page.getByRole("tab", { name: app.t("onboarding.prayers.tabQuick") }).click()
  await page.getByRole("radio", { name: app.t("onboarding.prayers.exactOption") }).click()
  await app.field("prayers.subuh").fill("30")
  await app.field("prayers.isya").fill("12")
  await app.button("common.next").click()

  // 2016-2026 with few missed days: 11 x 5. Period days are not known yet at this step.
  await app.choose("phase.pattern", app.t("phase.fasting.few_missed"))
  await expect(page.getByText("55", { exact: true })).toBeVisible()
  await app.button("common.next").click()

  await expect(app.heading("onboarding.menstruation.title")).toBeVisible()
  await expect(app.field("onboarding.menstruation.avgCycle")).toHaveValue("28")
  await app.field("onboarding.menstruation.avgPeriodRamadan").fill("7")
  await app.button("common.next").click()

  // Period days in Ramadan are owed too: 11 x (5 + 7).
  await expect(page.getByText("132", { exact: true })).toBeVisible()
  await app.button("onboarding.review.confirm").click()
  await expect(app.homeTitle()).toBeVisible()
  expect(supabase.added("prayer_ledger", "baseline").map((r) => [r.prayer, r.amount])).toEqual([["subuh", 30], ["isya", 12]])
  expect(supabase.added("fasting_ledger", "baseline").map((r) => r.amount)).toEqual([132])
  const stored = await page.evaluate(() => ({ ...localStorage }))
  expect(stored).toMatchObject({ qadha_gender: "female", qadha_avg_period_ramadan: "7" })
})

test("a new user picks habits first and is not asked about qadha", async ({ app, page, supabase }) => {
  await page.goto("/")
  await expect(app.heading("welcome.title")).toBeVisible()
  await expect(app.button("welcome.start")).toBeDisabled()
  await app.button("habits.presets.charity").click()
  await app.button("habits.presets.quran").click()
  await app.button("welcome.start").click()
  await expect(app.heading("habits.title")).toBeVisible()
  await expect.poll(() => supabase.tables.habits.map((h) => h.kind)).toEqual(["check", "check"])
  expect(supabase.tables.profiles[0].onboarded_at).toBeNull()

  await page.reload()
  await expect(app.heading("habits.title")).toBeVisible()
  await page.goto("/history")
  await expect(app.heading("qadhaIntro.title")).toBeVisible()
  await page.goto("/settings")
  await expect(app.heading("settings.title")).toBeVisible()
  await expect(app.button("log.adjustRemaining")).toHaveCount(0)
})

test("leaving the qadha setup goes back to its page and saves nothing", async ({ app, page, supabase }) => {
  await page.goto("/")
  await app.button("habits.presets.qadha").click()
  await app.button("welcome.start").click()
  await page.getByRole("link", { name: app.t("qadhaHabit.setUp") }).click()
  await page.getByRole("link", { name: app.t("qadhaIntro.start") }).click()
  await page.getByRole("link", { name: app.t("common.back") }).click()
  await expect(app.heading("qadhaIntro.title")).toBeVisible()
  expect(supabase.tables.profiles[0].onboarded_at).toBeNull()
})
