import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const session = { access_token: "token", user: { id: "me" } }

// The habit_imports table; undefined = the migration has not run
let imports: string[] | undefined
const table = {
  select: () => ({ eq: () => ({ abortSignal: async () => (imports ? { data: imports.map((link) => ({ link })) } : { error: { code: "PGRST205" } }) }) }),
  upsert: (rows: { user_id: string; link: string }[]) => ({ abortSignal: async () => void imports!.push(...rows.map((row) => row.link)) }),
}

vi.mock("~/lib/supabase", () => ({
  getSupabase: async () => ({ auth: { getSession: async () => ({ data: { session } }) }, from: () => table }),
  readStoredSession: () => session,
}))

const NAFAHAT = "https://nafahat.lzadhito.com/api/istiqamah"

async function load() {
  vi.resetModules()
  const habits = await import("~/lib/habits")
  const links = await import("~/lib/habit-links")
  // An upload that works
  const sync = async () => habits.settlePending({ ...habits.currentHabits().pending })
  return { ...habits, pullLinkedDays: (upload = sync) => links.pullLinkedDays(upload) }
}

const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

beforeEach(() => {
  imports = ["workout", "arabic", "sirah"]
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

  it("leaves a day unticked by hand, and counts days off", async () => {
    const m = await load()
    const { id } = m.addHabit({ name: "Arabic", kind: "check", link: "arabic", weekdays: [3, 4] })
    m.setValue("2026-03-12", id, 0)
    vi.stubGlobal("fetch", answer({ arabic: ["2026-03-10", "2026-03-11", "2026-03-12"] }))
    await m.pullLinkedDays()
    expect(m.currentHabits().logs).toEqual({ "2026-03-10": { [id]: 1 }, "2026-03-11": { [id]: 1 }, "2026-03-12": { [id]: 0 } })
    const habit = m.currentHabits().habits[0]
    expect([m.isDue(habit, "2026-03-10"), m.countsOn(m.currentHabits(), habit, "2026-03-10")]).toEqual([false, true])
    expect(m.streakOf(m.currentHabits(), habit, "2026-03-11")).toBe(2)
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

describe("the first pull", () => {
  beforeEach(() => {
    imports = []
  })

  it("adds a habit with its whole history, only for links that have days, and only once", async () => {
    const m = await load()
    const fetch = answer({ arabic: ["2020-01-05", "2026-03-10", "2026-03-13"], sirah: [] })
    vi.stubGlobal("fetch", fetch)
    await m.pullLinkedDays()
    expect(fetch).toHaveBeenCalledWith(NAFAHAT, expect.anything())
    const [habit, ...others] = m.currentHabits().habits
    expect(others).toEqual([])
    expect(habit).toMatchObject({ kind: "check", link: "arabic" })
    // Not the day after today
    expect(m.currentHabits().logs).toEqual({ "2020-01-05": { [habit.id]: 1 }, "2026-03-10": { [habit.id]: 1 } })
    expect(imports).toEqual(["arabic"])

    m.removeHabit(habit.id)
    await m.pullLinkedDays()
    expect(m.currentHabits().habits).toEqual([])
  })

  it("fills a habit that is already there instead of adding another", async () => {
    const m = await load()
    const { id } = m.addHabit({ name: "Mine", kind: "check", link: "sirah" })
    m.setValue("2025-06-01", id, 0)
    vi.stubGlobal("fetch", answer({ sirah: ["2025-06-01", "2025-06-02"] }))
    await m.pullLinkedDays()
    expect(m.currentHabits().habits).toHaveLength(1)
    expect(m.currentHabits().logs).toEqual({ "2025-06-01": { [id]: 0 }, "2025-06-02": { [id]: 1 } })
  })

  it("tries again when the upload failed, without a second habit", async () => {
    const m = await load()
    vi.stubGlobal("fetch", answer({ arabic: ["2025-06-02"] }))
    await expect(m.pullLinkedDays(async () => { throw new Error("offline") })).rejects.toThrow("offline")
    expect(imports).toEqual([])
    await m.pullLinkedDays()
    expect(imports).toEqual(["arabic"])
    expect(m.currentHabits().habits).toHaveLength(1)
  })

  it("two devices make the same habit", async () => {
    vi.stubGlobal("fetch", answer({ arabic: ["2025-06-02"] }))
    const first = await load()
    await first.pullLinkedDays()
    localStorage.clear()
    imports = []
    const second = await load()
    await second.pullLinkedDays()
    expect(second.currentHabits().habits[0].id).toBe(first.currentHabits().habits[0].id)
  })

  it("does not put the whole history in a habit someone else shared for anyone to do", async () => {
    const m = await load()
    m.applyServerHabits({ habits: [{ id: "s", name: "Ours", kind: "check", link: "arabic", ownerId: "spouse", groupId: "g" }], logs: {} })
    vi.stubGlobal("fetch", answer({ arabic: ["2025-06-02", "2026-03-12"] }))
    await m.pullLinkedDays()
    const own = m.currentHabits().habits.find((h) => h.id !== "s")!
    expect(m.currentHabits().logs).toEqual({ "2025-06-02": { [own.id]: 1 }, "2026-03-12": { [own.id]: 1, s: 1 } })
  })

  it("adds nothing while the imports table is missing", async () => {
    imports = undefined
    const m = await load()
    const fetch = answer({ arabic: ["2026-03-12"] })
    vi.stubGlobal("fetch", fetch)
    await m.pullLinkedDays()
    expect(fetch).not.toHaveBeenCalled()
  })
})
