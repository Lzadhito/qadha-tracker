import { describe, expect, it } from "vitest"
import { fromRows } from "~/lib/habit-sync"

describe("fromRows", () => {
  it("rebuilds habits with their kind fields and groups logs by day", () => {
    const store = fromRows(
      [
        { id: "a", name: "Baca", kind: "check", target: null, since: null, weekdays: [] },
        { id: "b", name: "Dzikir", kind: "count", target: 3, since: null, weekdays: [] },
        { id: "c", name: "Kamar", kind: "tasks", target: null, since: null, weekdays: [1, 3] },
        { id: "d", name: "Rokok", kind: "quit", target: null, since: "2026-12-20", weekdays: [] },
      ],
      [
        { habit_id: "a", day: "2026-12-27", value: 1 },
        { habit_id: "b", day: "2026-12-27", value: 2 },
      ]
    )
    expect(store.habits[1]).toEqual({ id: "b", name: "Dzikir", kind: "count", target: 3 })
    expect(store.habits[2]).toEqual({ id: "c", name: "Kamar", kind: "tasks", weekdays: [1, 3] })
    expect(store.habits[3]).toEqual({ id: "d", name: "Rokok", kind: "quit", since: "2026-12-20" })
    expect(store.logs).toEqual({ "2026-12-27": { a: 1, b: 2 } })
  })
})
