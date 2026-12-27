import { locale } from "~/lib/i18n"

// Monday first, the order of a weekly schedule. Values follow Date.getUTCDay().
export const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0]

// 0 = Sunday .. 6 = Saturday, in the app's language.
export function weekdayName(day: number, width: "long" | "short" = "long"): string {
  // 2026-12-27 is a Sunday
  return new Intl.DateTimeFormat(locale() === "id" ? "id-ID" : "en-US", { weekday: width, timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, 11, 27 + day))
  )
}
