import { describe, expect, it } from "vitest"
import { addMonths, columnOf, daysOfMonth, habitsOnDay, habitStarts, levelOf, progressOn } from "~/lib/habit-calendar"
import type { HabitStore } from "~/lib/habits"

const store: HabitStore = {
  habits: [
    { id: "a", name: "Quran", kind: "check", createdOn: "2026-03-02" },
    { id: "b", name: "Water", kind: "count", target: 4, createdOn: "2026-03-05" },
    { id: "c", name: "Workout", kind: "check", createdOn: "2026-03-10" },
  ],
  logs: { "2026-02-27": { a: 0 }, "2026-03-05": { a: 1, b: 2 }, "2026-03-06": { a: 1, b: 4, c: 1 } },
}

describe("habit calendar", () => {
  const starts = habitStarts(store)

  it("starts a habit on the day it was made, or on an earlier mark", () => {
    expect(Object.fromEntries(starts)).toEqual({ a: "2026-03-02", b: "2026-03-05", c: "2026-03-06" })
  })

  it("does not count a day against habits that came later", () => {
    expect(progressOn(store, starts, "2026-03-01")).toBeUndefined()
    expect(progressOn(store, starts, "2026-03-02")).toBe(0)
    expect(progressOn(store, starts, "2026-03-05")).toBe(0.75)
    expect(progressOn(store, starts, "2026-03-06")).toBe(1)
    expect(habitsOnDay(store, starts, "2026-03-05").map(({ habit, progress }) => [habit.id, progress])).toEqual([["a", 1], ["b", 0.5]])
  })

  it("colours any progress, and keeps the last colour for complete days", () => {
    expect([0, 0.01, 0.34, 0.67, 0.99, 1].map(levelOf)).toEqual([0, 1, 2, 3, 3, 4])
  })

  it("lays out months from Monday, across years and leap days", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(addMonths("2026-12", 1)).toBe("2027-01")
    expect(daysOfMonth("2028-02")).toHaveLength(29)
    expect(columnOf("2026-03-01")).toBe(7) // Sunday
    expect(columnOf("2026-06-01")).toBe(1) // Monday
  })
})
