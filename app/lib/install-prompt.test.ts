import { describe, expect, it } from "vitest"
import { isDismissed, isIosSafari } from "./install-prompt"

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1"
const IOS_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0 Mobile/15E148 Safari/604.1"
const ANDROID = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36"

describe("isIosSafari", () => {
  it("is true for iOS Safari", () => expect(isIosSafari(SAFARI, false)).toBe(true))
  it("is false for iOS Chrome, Android, and an installed app", () => {
    expect(isIosSafari(IOS_CHROME, false)).toBe(false)
    expect(isIosSafari(ANDROID, false)).toBe(false)
    expect(isIosSafari(SAFARI, true)).toBe(false)
  })
})

describe("isDismissed", () => {
  const now = Date.UTC(2026, 11, 29)
  it("is false when never dismissed", () => expect(isDismissed(null, now)).toBe(false))
  it("is true shortly after dismissing", () => expect(isDismissed(String(now - 86_400_000), now)).toBe(true))
  it("is false after 30 days", () => expect(isDismissed(String(now - 31 * 86_400_000), now)).toBe(false))
})
