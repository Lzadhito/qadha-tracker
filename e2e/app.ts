import { test as base, expect, type Locator, type Page } from "@playwright/test"
import i18next from "i18next"
import en from "../app/lib/i18n/locales/en.json" with { type: "json" }
import id from "../app/lib/i18n/locales/id.json" with { type: "json" }
import { SESSION, SupabaseStub, UID } from "./supabase-stub"

// Everything the specs know about the screens goes through this driver, so a redesign or another
// UI library only has to change this file.

export const PRAYERS = ["subuh", "zuhur", "asar", "maghrib", "isya"] as const
export type Prayer = (typeof PRAYERS)[number]

// Thursday 12 March 2026, 18:30 in Jakarta: inside the Maghrib slot.
export const NOW = new Date("2026-03-12T18:30:00+07:00")

export const SESSION_KEY = "sb-stub-auth-token"

export class App {
  constructor(
    readonly page: Page,
    readonly lang: "id" | "en",
    readonly t: (key: string, vars?: Record<string, unknown>) => string
  ) {}

  prayerName(prayer: Prayer) {
    return this.t(`prayers.${prayer}`)
  }

  // Home ------------------------------------------------------------------

  async openHome() {
    await this.page.goto("/log")
    await expect(this.homeTitle()).toBeVisible()
  }

  homeTitle() {
    return this.page.getByRole("heading", { name: this.t("log.title") })
  }

  prayerRow(prayer: Prayer): Locator {
    return this.page
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("heading", { name: this.prayerName(prayer), exact: true }) })
  }

  logButton(prayer: Prayer) {
    return this.button("prayerCard.log", { prayer: this.prayerName(prayer) })
  }

  undoButton(prayer: Prayer) {
    return this.button("prayerCard.undoOne", { prayer: this.prayerName(prayer) })
  }

  async expectRemaining(prayer: Prayer, days: number) {
    await expect(this.prayerRow(prayer).getByText(this.daysLeft(days), { exact: true })).toBeVisible()
  }

  // How the app writes a number of days shorter than a month.
  daysLeft(days: number) {
    return this.t("duration.day", { count: days })
  }

  async expectTodayCount(prayer: Prayer, count: number) {
    if (count === 0) await expect(this.undoButton(prayer)).toHaveCount(0)
    else await expect(this.undoButton(prayer)).toHaveText(`×${count}`)
  }

  async expectPending(count: number) {
    // Either plural form, or "1 log waiting" would already pass for none in English.
    const [one, other] = [1, 7].map((n) =>
      this.page.getByText(this.t("log.pendingSync", { count: n }).replace(String(n), "").trim())
    )
    if (count === 0) await expect(one.or(other)).toHaveCount(0)
    else await expect(this.page.getByText(this.t("log.pendingSync", { count }))).toBeVisible()
  }

  async openPrayerSheet(prayer: Prayer) {
    await this.button("prayerCard.pickDateFor", { prayer: this.prayerName(prayer) }).click()
    return this.sheet(this.t("dayLog.titleOne", { prayer: this.prayerName(prayer) }))
  }

  async openDaySheet() {
    await this.page.getByRole("button", { name: this.t("log.logByDay") }).click()
    return this.sheet(this.t("dayLog.title"))
  }

  sheet(name: string) {
    return this.page.getByRole("dialog", { name })
  }

  cell(sheet: Locator, prayer: Prayer, anchor: Prayer) {
    return sheet.getByRole("button", {
      name: this.t("dayLog.cell", { prayer: this.prayerName(prayer), anchor: this.prayerName(anchor) }),
      exact: true,
    })
  }

  // A day of March 2026 in any calendar inside `scope`.
  day(scope: Locator | Page, day: number) {
    return scope.getByRole("grid").getByRole("button", { name: this.dayName(day) })
  }

  private dayName(day: number) {
    const month = this.lang === "id" ? "Maret" : "March"
    return new RegExp(`\\b(${day} ${month}|${month} ${day}),? 2026`)
  }

  async pickRange(sheet: Locator, from: number, to: number) {
    await this.day(sheet, from).click()
    await this.day(sheet, to).click()
  }

  async expectDayCount(day: number, count: number) {
    await expect(this.day(this.page, day)).toHaveAccessibleName(
      new RegExp(`${this.t("calendar.hasQadha", { count })}$`)
    )
  }

  // What is drawn on a day of the home calendar.
  dayMarks(day: number) {
    return this.page
      .getByRole("gridcell")
      .filter({ has: this.page.getByRole("button", { name: this.dayName(day) }) })
      .locator("[data-mark]")
      .evaluateAll((marks) => marks.map((mark) => mark.getAttribute("data-mark")))
  }

  // Shared ----------------------------------------------------------------

  button(key: string, vars?: Record<string, unknown>) {
    return this.page.getByRole("button", { name: this.t(key, vars), exact: true })
  }

  async goBack() {
    await this.page.getByRole("link", { name: this.t("common.back") }).click()
  }

  heading(key: string) {
    return this.page.getByRole("heading", { name: this.t(key), exact: true })
  }

  // The last field with this label.
  field(key: string, scope: Locator | Page = this.page) {
    return scope.getByLabel(this.t(key), { exact: true }).last()
  }

  async choose(labelKey: string, option: string, scope: Locator | Page = this.page) {
    await this.field(labelKey, scope).selectOption({ label: option })
  }
}

interface Fixtures {
  lang: "id" | "en"
  supabase: SupabaseStub
  app: App
  signedIn: boolean
}

export const test = base.extend<Fixtures>({
  // Signed in and onboarded unless a spec says otherwise.
  signedIn: [true, { option: true }],

  lang: async ({ locale }, use) => use(locale === "id-ID" ? "id" : "en"),

  supabase: async ({ context, signedIn, lang }, use) => {
    const stub = new SupabaseStub()
    if (signedIn) {
      stub.tables.profiles.push({ user_id: UID, locale: lang, timezone: "Asia/Jakarta", onboarded_at: "2026-01-01T00:00:00Z" })
      for (const prayer of PRAYERS)
        stub.seedPrayer({ prayer, entry_type: "baseline", amount: 10, logged_at: "2026-01-01T00:00:00Z" })
      stub.seedFasting({ entry_type: "baseline", amount: 5, logged_at: "2026-01-01T00:00:00Z" })
      // Had the qadha habit and removed it; e2e/qadha-habit.spec.ts covers having it
      stub.tables.habit_imports = [{ user_id: UID, link: "qadha" }]
    }
    await stub.attach(context)
    await use(stub)
  },

  app: async ({ page, supabase: _stub, signedIn, lang }, use) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.clock.setFixedTime(NOW)
    if (signedIn) {
      // Only on the first load, so sign-out and reload tests see the app's own changes.
      await page.addInitScript(
        ([key, session]) => {
          if (localStorage.getItem("e2e-seeded")) return
          localStorage.setItem("e2e-seeded", "1")
          localStorage.setItem(key, session)
        },
        [SESSION_KEY, JSON.stringify(SESSION)]
      )
    }
    const i18n = i18next.createInstance()
    await i18n.init({
      lng: lang,
      resources: { id: { translation: id }, en: { translation: en } },
      interpolation: { escapeValue: false },
    })
    await use(new App(page, lang, (key, vars) => i18n.t(key, vars ?? {}) as string))
    expect(errors, "uncaught errors on the page").toEqual([])
  },
})

export { expect }
