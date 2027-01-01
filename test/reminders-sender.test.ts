import { describe, expect, test } from "vitest"
import { isPushService, notice, testNotice } from "../supabase/functions/send-reminders/messages"

const habit = { habit_id: "a", name: "Dzikir pagi", ask: false, items_left: null }

describe("the words of a notification", () => {
  test("one habit shows its name, and what is left or a question", () => {
    expect(notice([habit], "id", false, "s")).toEqual({ title: "Dzikir pagi", body: "Sudah waktunya.", tag: "habits-s", url: "/habits" })
    expect(notice([{ ...habit, items_left: 2 }], "en", false, "s").body).toBe("2 still to tick.")
    expect(notice([{ ...habit, ask: true }], "id", false, "s").body).toBe("Sudah dikerjakan?")
  })

  test("several come as one", () => {
    expect(notice([habit, { ...habit, name: "Baca" }], "id", false, "s")).toMatchObject({ title: "2 habit menunggu", body: "Dzikir pagi, Baca" })
  })

  test("hidden names are nowhere in it", () => {
    for (const habits of [[habit], [habit, habit]]) expect(JSON.stringify(notice(habits, "en", true, "s"))).not.toContain("Dzikir")
  })

  test("a test message", () => {
    expect(testNotice("en").body).toBe("The test notification works.")
  })
})

test("a test only goes to a browser's push service", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-sg2p.notify.windows.com/w/x"]) {
    expect(isPushService(ok)).toBe(true)
  }
  for (const bad of ["http://fcm.googleapis.com/x", "https://example.com/x", "https://push.apple.com.example.com/x", "https://fcm.googleapis.com:8443/x", "https://evilgoogle.com/x", "no"]) {
    expect(isPushService(bad)).toBe(false)
  }
})
