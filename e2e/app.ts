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
    await this.page.goto("/")
    await expect(this.homeTitle()).toBeVisible()
  }

  homeTitle() {
    return this.page.getByRole("heading", { name: this.t("log.title") })
  }

  prayerRow(prayer: Prayer): Locator {
    return this.page
      .locator("div")
      .filter({ has: this.page.getByText(this.prayerName(prayer), { exact: true }) })
      .filter({ has: this.page.getByRole("button", { name: this.t("prayerCard.qadha") }) })
      .last()
  }

  logButton(prayer: Prayer) {
    return this.prayerRow(prayer).getByRole("button", { name: this.t("prayerCard.qadha") })
  }

  undoButton(prayer: Prayer) {
    return this.prayerRow(prayer).getByRole("button", { name: this.t("prayerCard.undoTitle") })
  }

  async expectRemaining(prayer: Prayer, days: number) {
    const duration = this.t("duration.day", { count: days })
    await expect(this.prayerRow(prayer)).toContainText(this.t("prayerCard.remaining", { duration }))
  }

  async expectTodayCount(prayer: Prayer, count: number) {
    const label = this.prayerRow(prayer).getByText(/×\d/)
    if (count === 0) await expect(label).toHaveCount(0)
    else await expect(label).toContainText(this.t("prayerCard.todayCount", { count }))
  }

  async expectPending(count: number) {
    const label = this.page.getByText(this.t("log.pendingSync", { count: 7 }).replace("7", "").trim())
    if (count === 0) await expect(label).toHaveCount(0)
    else await expect(this.page.getByText(this.t("log.pendingSync", { count }))).toBeVisible()
  }

  async openPrayerSheet(prayer: Prayer) {
    await this.prayerRow(prayer).getByRole("button", { name: this.t("prayerCard.pickDate") }).click()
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
    return scope.getByRole("grid").getByRole("button", { name: new RegExp(`March ${day}(st|nd|rd|th),`) })
  }

  // The sheet opens with yesterday (the 11th) chosen, and one tap on an earlier day extends to it.
  async pickRange(sheet: Locator, from: number, _to: 11) {
    await this.day(sheet, from).click()
  }

  async expectDayCount(day: number, count: number) {
    await expect(this.day(this.page, day)).toContainText(this.t("calendar.hasQadha", { count }))
  }

  // Shared ----------------------------------------------------------------

  button(key: string, vars?: Record<string, unknown>) {
    return this.page.getByRole("button", { name: this.t(key, vars), exact: true })
  }

  async goBack() {
    await this.page.getByRole("button", { name: this.t("common.back") }).click()
  }

  heading(key: string) {
    return this.page.getByRole("heading", { name: this.t(key), exact: true })
  }

  // The field that follows a visible label, whether or not the two are linked.
  field(key: string, scope: Locator | Page = this.page) {
    return scope
      .locator("div")
      .filter({ has: this.page.getByText(this.t(key), { exact: true }) })
      .filter({ has: this.page.locator("input") })
      .last()
      .locator("input")
      .first()
  }

  async choose(labelKey: string, option: string, scope: Locator | Page = this.page) {
    await scope
      .locator("div")
      .filter({ has: this.page.getByText(this.t(labelKey), { exact: true }) })
      .filter({ has: this.page.locator("[aria-haspopup=listbox], [role=combobox]") })
      .last()
      .locator("[aria-haspopup=listbox], [role=combobox]")
      .first()
      .click()
    await this.page.getByRole("option", { name: option, exact: true }).click()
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
