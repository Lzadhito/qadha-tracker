import { createMemo, createRoot, flush } from "solid-js"
import { beforeEach, expect, it } from "vitest"
import i18n, { locale, t } from "."

beforeEach(async () => {
  await i18n.changeLanguage("en")
  flush()
})

it("picks the plural form", () => {
  expect(t("duration.day", { count: 1 })).toBe("1 day")
  expect(t("duration.day", { count: 3 })).toBe("3 days")
})

it("updates rendered text and the page language when the language changes", async () => {
  const [text, dispose] = createRoot((dispose) => [createMemo(() => t("prayers.maghrib")), dispose] as const)
  expect(text()).toBe("Maghrib")
  await i18n.changeLanguage("id")
  flush()
  expect(text()).toBe("Magrib")
  expect(locale()).toBe("id")
  expect(document.documentElement.lang).toBe("id")
  dispose()
})
