import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const session = { access_token: "token", user: { id: "me" } }

vi.mock("~/lib/supabase", () => ({
  getSupabase: async () => ({ auth: { getSession: async () => ({ data: { session } }) } }),
  readStoredSession: () => session,
}))

const NAFAHAT = "https://nafahat.lzadhito.com/api/istiqamah"

async function load() {
  vi.resetModules()
  return { ...(await import("~/lib/habits")), ...(await import("~/lib/habit-links")) }
}

const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-03-12T12:00:00+07:00")) // Thursday
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("pullLinkedDays", () => {
  it("asks once per app and marks the days each habit is linked to", async () => {
    const m = await load()
    const arabic = m.addHabit({ name: "Arabic", kind: "check", link: "arabic" })
    const sirah = m.addHabit({ name: "Sirah", kind: "check", link: "sirah" })
    const fetch = answer({ arabic: ["2026-03-10", "2026-03-12"], sirah: ["2026-03-11", "2026-01-01"] })
    vi.stubGlobal("fetch", fetch)
    await m.pullLinkedDays()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(`${NAFAHAT}?since=2026-02-26`, expect.objectContaining({ headers: { Authorization: "Bearer token" } }))
    expect(m.currentHabits().logs).toEqual({
      "2026-03-10": { [arabic.id]: 1 },
      "2026-03-11": { [sirah.id]: 1 },
      "2026-03-12": { [arabic.id]: 1 },
    })
    expect(Object.keys(m.currentHabits().pending!)).toContain(`log:2026-03-12:${arabic.id}`)
  })

  it("leaves a day unticked by hand, and days the habit is not due", async () => {
    const m = await load()
    const { id } = m.addHabit({ name: "Arabic", kind: "check", link: "arabic", weekdays: [3, 4] })
    m.setValue("2026-03-12", id, 0)
    vi.stubGlobal("fetch", answer({ arabic: ["2026-03-10", "2026-03-11", "2026-03-12"] }))
    await m.pullLinkedDays()
    expect(m.currentHabits().logs).toEqual({ "2026-03-11": { [id]: 1 }, "2026-03-12": { [id]: 0 } })
  })

  it("asks nothing without a linked habit, and changes nothing when the app refuses", async () => {
    const m = await load()
    const fetch = answer({}, 503)
    vi.stubGlobal("fetch", fetch)
    m.addHabit({ name: "Read", kind: "check" })
    await m.pullLinkedDays()
    expect(fetch).not.toHaveBeenCalled()
    m.addHabit({ name: "Sirah", kind: "check", link: "sirah" })
    await m.pullLinkedDays()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(m.currentHabits().logs).toEqual({})
  })

  it("only a plain tick can be linked", async () => {
    const m = await load()
    expect(m.addHabit({ name: "a", kind: "count", target: 2, link: "arabic" }).link).toBeUndefined()
    const habit = m.addHabit({ name: "b", kind: "check", link: "arabic" })
    m.updateHabit(habit.id, { link: undefined })
    expect(m.currentHabits().habits.find((h) => h.id === habit.id)!.link).toBeUndefined()
  })
})
