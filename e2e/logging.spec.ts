import { expect, test, type Prayer } from "./app"

test("opens home with the remaining counts", async ({ app, page }) => {
  await app.openHome()
  await expect(page).toHaveURL(/\/log$/)
  for (const prayer of ["subuh", "zuhur", "asar", "maghrib", "isya"] as const) await app.expectRemaining(prayer, 10)
})

test("one tap logs a qadha for today and the toast undoes it", async ({ app, page, supabase }) => {
  await app.openHome()
  await app.expectRemaining("asar", 10)
  await app.logButton("asar").click()

  await expect(page.getByRole("dialog")).toHaveCount(0)
  await app.expectRemaining("asar", 9)
  await app.expectTodayCount("asar", 1)
  await expect(
    page.getByText(app.t("prayerCard.loggedAfter", { prayer: app.prayerName("asar"), anchor: app.prayerName("maghrib") }))
  ).toBeVisible()
  await expect.poll(() => supabase.added("prayer_ledger", "qadha").length).toBe(1)
  expect(supabase.added("prayer_ledger", "qadha")[0]).toMatchObject({ prayer: "asar", anchor: "maghrib", amount: -1 })

  await app.button("common.undo").click()
  await app.expectRemaining("asar", 10)
  await app.expectTodayCount("asar", 0)
  await expect.poll(() => supabase.added("prayer_ledger", "qadha").length).toBe(0)
})

test("the row counts today's logs and undoes one at a time", async ({ app, supabase }) => {
  await app.openHome()
  for (let i = 0; i < 3; i++) await app.logButton("subuh").click()
  await app.expectTodayCount("subuh", 3)
  await app.undoButton("subuh").click()
  await app.expectTodayCount("subuh", 2)
  await app.expectRemaining("subuh", 8)
  await expect.poll(() => supabase.added("prayer_ledger", "qadha").length).toBe(2)
})

test("a paid-off prayer stays today and is hidden otherwise", async ({ app, page, supabase }) => {
  supabase.seedPrayer({ prayer: "asar", entry_type: "adjustment", amount: -9, logged_at: "2026-02-01T00:00:00Z" })
  supabase.seedPrayer({ prayer: "isya", entry_type: "adjustment", amount: -10, logged_at: "2026-02-01T00:00:00Z" })
  await app.openHome()
  await app.expectRemaining("asar", 1)
  await expect(app.prayerRow("isya")).toHaveCount(0)
  await app.logButton("asar").click()
  await expect(app.prayerRow("asar")).toContainText(app.t("prayerCard.allPaidOff"))
  await app.undoButton("asar").click()
  await app.expectRemaining("asar", 1)
  await expect(page.getByText(app.t("log.allPrayersPaidOff"))).toHaveCount(0)
})

test("says so once every prayer and fast is made up", async ({ app, page, supabase }) => {
  for (const table of ["prayer_ledger", "fasting_ledger"] as const)
    for (const row of supabase.tables[table]) row.amount = 0
  await app.openHome()
  await expect(page.getByText(app.t("log.allPrayersPaidOff"))).toBeVisible()
  await expect(app.prayerRow("subuh")).toHaveCount(0)
  await expect(page.getByText(app.t("fastingCard.done"))).toBeVisible()
  await expect(app.button("fastingCard.log1Fast")).toHaveCount(0)
})

test("backfills one prayer for yesterday", async ({ app, supabase }) => {
  await app.openHome()
  const sheet = await app.openPrayerSheet("subuh")
  await expect(app.cell(sheet, "zuhur", "subuh")).toHaveCount(0)
  const save = (count: number) => sheet.getByRole("button", { name: app.t("dayLog.save", { count }) })
  await expect(save(0)).toBeDisabled()
  await app.cell(sheet, "subuh", "zuhur").click()
  await app.cell(sheet, "subuh", "isya").click()
  await save(2).click()
  await expect(sheet).toBeHidden()

  await expect.poll(() => supabase.added("prayer_ledger", "qadha").length).toBe(2)
  const rows = supabase.added("prayer_ledger", "qadha")
  expect(rows.map((r) => r.anchor).sort()).toEqual(["isya", "zuhur"])
  expect(rows.every((r) => r.logged_at === "2026-03-11T05:00:00.000Z")).toBe(true)
  await app.expectRemaining("subuh", 8)
  await app.expectTodayCount("subuh", 0)
})

test("the day sheet shows what is already logged", async ({ app, supabase }) => {
  supabase.seedPrayer({ prayer: "subuh", anchor: "maghrib", entry_type: "qadha", amount: -1, logged_at: "2026-03-11T05:00:00Z" })
  await app.openHome()
  const sheet = await app.openDaySheet()
  await expect(app.cell(sheet, "subuh", "maghrib")).toBeDisabled()
  await app.cell(sheet, "subuh", "zuhur").click()
  await app.cell(sheet, "isya", "isya").click()
  await sheet.getByRole("button", { name: app.t("dayLog.save", { count: 2 }) }).click()
  await expect.poll(() => supabase.added("prayer_ledger", "qadha").length).toBe(3)
})

test("logs the same cells on a range of days", async ({ app, supabase }) => {
  await app.openHome()
  const sheet = await app.openDaySheet()
  await sheet.getByRole("button", { name: app.t("dayLog.otherDate") }).click()
  await expect(app.day(sheet, 13)).toBeDisabled()
  await app.pickRange(sheet, 9, 11)
  await app.cell(sheet, "zuhur", "asar").click()
  await sheet.getByRole("button", { name: app.t("dayLog.saveDays", { count: 1, days: 3 }) }).click()
  await expect.poll(() => supabase.added("prayer_ledger", "qadha").map((r) => r.logged_at)).toEqual([
    "2026-03-09T05:00:00.000Z",
    "2026-03-10T05:00:00.000Z",
    "2026-03-11T05:00:00.000Z",
  ])
})

test("logs a fast now and on a chosen date", async ({ app, page, supabase }) => {
  await app.openHome()
  const remaining = (count: number) => page.getByText(app.t("fastingCard.daysRemaining", { count }))
  await expect(remaining(5)).toBeVisible()
  const sheet = app.sheet(app.t("fastingCard.whenFast"))

  await app.button("fastingCard.log1Fast").click()
  await sheet.getByRole("button", { name: app.t("common.rightNow") }).click()
  await expect(sheet).toBeHidden()
  await expect(remaining(4)).toBeVisible()

  await app.button("fastingCard.log1Fast").click()
  await expect(sheet.getByRole("button", { name: app.t("fastingCard.selectDateAbove") })).toBeDisabled()
  await app.day(sheet, 10).click()
  await sheet.locator("input[type=time]").fill("05:15")
  await sheet.getByRole("button", { name: app.t("fastingCard.logForAt", { date: "10 Mar 2026", time: "05:15" }) }).click()
  await expect(remaining(3)).toBeVisible()
  await expect.poll(() => supabase.added("fasting_ledger", "qadha").map((r) => r.logged_at)).toEqual([
    "2026-03-12T11:30:00.000Z",
    "2026-03-09T22:15:00.000Z",
  ])
})

test("adjusts the remaining counts from settings", async ({ app, page, supabase }) => {
  await app.openHome()
  await page.getByRole("link", { name: app.t("nav.settings") }).click()
  await app.button("log.adjustRemaining").click()
  const sheet = app.sheet(app.t("adjust.title"))
  await expect(app.field("prayers.zuhur", sheet)).toHaveValue("10")
  await app.field("prayers.zuhur", sheet).fill("7")
  await app.field("adjust.daysRemaining", sheet).fill("6")
  await sheet.getByRole("button", { name: app.t("adjust.saveAdjustments") }).click()
  await expect(sheet).toBeHidden()
  await expect.poll(() => supabase.added("fasting_ledger", "adjustment").length).toBe(1)
  expect(supabase.added("prayer_ledger", "adjustment")).toMatchObject([{ prayer: "zuhur", amount: -3 }])
  expect(supabase.added("fasting_ledger", "adjustment")).toMatchObject([{ amount: 1 }])
  await app.goBack()
  await app.expectRemaining("zuhur", 7)
})

test("the calendar shows one dot per qadha, and a number past ten", async ({ app, supabase }) => {
  const seed = (day: string, prayer: Prayer, count: number) => {
    for (let i = 0; i < count; i++)
      supabase.seedPrayer({ prayer, entry_type: "qadha", amount: -1, logged_at: `2026-03-${day}T05:00:00Z` })
  }
  seed("03", "isya", 1)
  seed("03", "subuh", 3)
  seed("04", "zuhur", 10)
  seed("05", "zuhur", 11)
  await app.openHome()
  await app.expectDayCount(3, 4)
  expect(await app.dayMarks(3)).toEqual(["subuh", "subuh", "subuh", "isya"])
  expect(await app.dayMarks(4)).toEqual(Array(10).fill("zuhur"))
  await app.expectDayCount(5, 11)
  expect(await app.dayMarks(5)).toEqual(["count"])
})

test("the calendar opens a day's entries and one entry", async ({ app, page, supabase }) => {
  supabase.seedPrayer({ prayer: "subuh", anchor: "isya", entry_type: "qadha", amount: -1, logged_at: "2026-03-05T05:00:00Z" })
  supabase.seedFasting({ entry_type: "qadha", amount: -1, logged_at: "2026-03-05T05:00:00Z" })
  await app.openHome()
  await app.expectDayCount(5, 2)
  expect(await app.dayMarks(5)).toEqual(["subuh", "fasting"])
  expect(await app.dayMarks(6)).toEqual([])
  await app.day(page, 6).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await app.day(page, 5).click()
  const rows = page.getByRole("dialog").getByRole("link")
  await expect(rows).toHaveCount(2)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(app.day(page, 5)).toBeFocused()
  await page.keyboard.press("Enter")
  await rows.filter({ hasText: app.prayerName("subuh") }).click()
  await expect(app.heading("history.entryDetail")).toBeVisible()
  await page.goBack()
  await expect(app.homeTitle()).toBeVisible()
})

test("home fits a small screen with targets large enough to tap", async ({ app, page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await app.openHome()
  await app.logButton("maghrib").click()
  await expect(app.undoButton("maghrib")).toBeVisible()
  await app.button("common.undo").click() // the toast would cover what is below it
  await expect(app.button("common.undo")).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  // A button drawn smaller than 44px has to react to taps around it, so for those this asks the
  // page what a tap near the edge would hit (21px, because hit testing rounds to whole pixels).
  const small = await page
    .getByRole("main")
    .locator("button, a")
    .evaluateAll((targets) =>
      targets
        .filter((target) => {
          target.scrollIntoView({ block: "center" })
          const box = target.getBoundingClientRect()
          if (box.width >= 44 && box.height >= 44) return false
          const x = box.x + box.width / 2
          const y = box.y + box.height / 2
          const points = [[x - 21, y], [x + 21, y], [x, y - 21], [x, y + 21]]
          return !points.every(([px, py]) => target.contains(document.elementFromPoint(px, py)))
        })
        .map((target) => target.getAttribute("aria-label") ?? target.textContent)
    )
  expect(small).toEqual([])
})
