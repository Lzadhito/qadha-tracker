import { describe, expect, it } from "vitest"
import {
  addDays,
  addHabit,
  amountOf,
  choreOn,
  cleanDays,
  currentHabits,
  dayProgress,
  daysBetween,
  isDue,
  isDone,
  restartQuit,
  streakOf,
  toggleItem,
  updateHabit,
  weekdayOf,
  withPending,
  type Habit,
  type HabitStore,
} from "~/lib/habits"

const check: Habit = { id: "a", name: "Baca Al-Qur'an", kind: "check" }
const count: Habit = { id: "b", name: "Dzikir", kind: "count", target: 3 }
const chores: Habit = { id: "c", name: "Beresin kamar", kind: "tasks", weekdays: [1] }

const store = (logs: HabitStore["logs"]): HabitStore => ({ habits: [], logs })

describe("day arithmetic", () => {
  it("steps over month and year edges", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28")
  })

  it("counts whole days between keys", () => {
    expect(daysBetween("2026-12-20", "2026-12-27")).toBe(7)
    expect(daysBetween("2026-12-27", "2026-12-27")).toBe(0)
  })

  it("gives the WIB weekday", () => {
    // 2026-12-27 is a Sunday
    expect(weekdayOf("2026-12-27")).toBe(0)
    expect(weekdayOf("2026-12-28")).toBe(1)
  })
})

describe("due days", () => {
  it("is every day for check, count and quit habits", () => {
    expect(isDue(check, "2026-12-27")).toBe(true)
    expect(isDue(count, "2026-12-27")).toBe(true)
  })

  it("follows the weekdays for a chore", () => {
    expect(isDue(chores, "2026-12-28")).toBe(true) // Monday
    expect(isDue(chores, "2026-12-29")).toBe(false) // Tuesday
  })
})

describe("streaks", () => {
  it("counts done days ending today", () => {
    const s = store({
      "2026-12-25": { a: 1 },
      "2026-12-26": { a: 1 },
      "2026-12-27": { a: 1 },
    })
    expect(streakOf(s, check, "2026-12-27")).toBe(3)
  })

  it("keeps the streak while today is not done yet", () => {
    const s = store({ "2026-12-25": { a: 1 }, "2026-12-26": { a: 1 } })
    expect(streakOf(s, check, "2026-12-27")).toBe(2)
  })

  it("stops at the first missed day", () => {
    const s = store({ "2026-12-24": { a: 1 }, "2026-12-26": { a: 1 }, "2026-12-27": { a: 1 } })
    expect(streakOf(s, check, "2026-12-27")).toBe(2)
  })

  it("needs the count to reach its target each day", () => {
    const s = store({ "2026-12-26": { b: 2 }, "2026-12-27": { b: 3 } })
    expect(streakOf(s, count, "2026-12-27")).toBe(1)
  })

  it("skips days a chore is not due", () => {
    const s = store({ "2026-12-28": { c: 1 } })
    expect(streakOf(s, chores, "2026-12-29")).toBe(1)
  })
})

describe("clean days", () => {
  it("counts from the start day", () => {
    const quit: Habit = { id: "q", name: "Rokok", kind: "quit", since: "2026-12-20" }
    expect(cleanDays(quit, "2026-12-27")).toBe(7)
  })

  it("is zero for a habit without a start", () => {
    expect(cleanDays(check, "2026-12-27")).toBe(0)
  })
})

describe("withPending", () => {
  const server: HabitStore = {
    habits: [check, count],
    logs: { "2026-12-26": { a: 1, b: 2 }, "2026-12-27": { b: 1 } },
  }
  const local = (pending: string[], over: Partial<HabitStore> = {}): HabitStore => ({
    habits: [check, count],
    logs: {},
    ...over,
    pending: Object.fromEntries(pending.map((key) => [key, "x"])),
  })

  it("takes the server's copy when nothing is waiting", () => {
    const merged = withPending(server, local([], { habits: [chores], logs: { "2026-12-27": { a: 1 } } }))
    expect(merged.habits).toEqual(server.habits)
    expect(merged.logs).toEqual(server.logs)
  })

  it("keeps a new habit and marks and unmarks that were not sent", () => {
    const merged = withPending(
      server,
      local(["habit:c", "log:2026-12-27:a", "log:2026-12-26:a"], {
        habits: [chores],
        logs: { "2026-12-27": { a: 1 }, "2026-12-26": { a: 0 } },
      })
    )
    expect(merged.habits).toEqual([check, count, chores])
    expect(merged.logs).toEqual({ "2026-12-26": { a: 0, b: 2 }, "2026-12-27": { a: 1, b: 1 } })
  })

  it("does not bring back a habit removed here", () => {
    const merged = withPending(server, local(["gone:b"], { habits: [check] }))
    expect(merged.habits).toEqual([check])
    expect(merged.logs).toEqual({ "2026-12-26": { a: 1 } })
  })
})

describe("checklists", () => {
  const list: Habit = { id: "l", name: "Dzikir", kind: "check", items: ["Pagi", "Petang"] }

  it("is done once every item is ticked", () => {
    const one = toggleItem(0, 1)
    expect(amountOf(list, one)).toEqual({ done: 1, of: 2 })
    expect(isDone(list, one)).toBe(false)
    expect(isDone(list, toggleItem(one, 0))).toBe(true)
    expect(toggleItem(one, 1)).toBe(0)
  })
})

describe("dayProgress", () => {
  it("averages what is due and leaves out the rest", () => {
    const s: HabitStore = {
      habits: [check, count, chores, { id: "q", name: "Rokok", kind: "quit", since: "2026-12-01" }],
      logs: { "2026-12-27": { a: 1, b: 9 }, "2026-12-28": { b: 1 } },
    }
    expect(dayProgress(s, "2026-12-27")).toBe(1) // Sunday: no chore, and more than the target is still 1
    expect(dayProgress(s, "2026-12-28")).toBeCloseTo(1 / 9)
    expect(dayProgress({ habits: [chores], logs: {} }, "2026-12-27")).toBeUndefined()
  })
})

describe("chores", () => {
  it("has its own text per weekday, or the habit's name for older habits", () => {
    const week: Habit = { ...chores, chores: { 1: "Kamar mandi" } }
    expect(choreOn(week, "2026-12-28")).toBe("Kamar mandi")
    expect(choreOn(chores, "2026-12-28")).toBe("Beresin kamar")
  })
})

describe("saving a habit", () => {
  const today = "2026-12-27"

  it("keeps only what its kind uses", () => {
    const extra = { target: 5, unit: " menit ", items: ["a", " "], weekdays: [1], chores: { 2: " Dapur ", 3: "" }, since: "2026-12-01" }
    const saved = (kind: Habit["kind"]) => {
      const { id: _, ...rest } = addHabit({ name: " X ", kind, ...extra }, today)
      return rest
    }
    expect(saved("check")).toEqual({ name: "X", kind: "check", items: ["a"], weekdays: [1] })
    expect(saved("count")).toEqual({ name: "X", kind: "count", target: 5, unit: "menit", weekdays: [1] })
    expect(saved("quit")).toEqual({ name: "X", kind: "quit", since: "2026-12-01" })
    expect(saved("tasks")).toEqual({ name: "X", kind: "tasks", chores: { 2: "Dapur" }, weekdays: [2] })
  })

  it("moves the days of a chore habit along with its chores", () => {
    const { id } = addHabit({ name: "Rumah", kind: "tasks", chores: { 1: "Dapur" } }, today)
    updateHabit(id, { chores: { 1: "", 4: "Teras" } }, today)
    expect(currentHabits().habits.find((h) => h.id === id)).toMatchObject({ weekdays: [4], chores: { 4: "Teras" } })
    expect(currentHabits().pending).toHaveProperty([`habit:${id}`])
  })

  it("can take back starting again", () => {
    const { id } = addHabit({ name: "Rokok", kind: "quit", since: "2026-01-01" }, today)
    const since = () => currentHabits().habits.find((h) => h.id === id)!.since
    restartQuit(id, "2026-02-01")
    expect(since()).toBe("2026-02-01")
    restartQuit(id, "2026-01-01")
    expect(since()).toBe("2026-01-01")
  })
})
