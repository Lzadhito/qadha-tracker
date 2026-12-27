import { describe, expect, it } from "vitest"
import {
  addDays,
  cleanDays,
  daysBetween,
  isDue,
  streakOf,
  weekdayOf,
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
