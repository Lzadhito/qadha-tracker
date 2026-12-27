import { describe, expect, it } from "vitest"
import { fromRows } from "~/lib/habit-sync"

const base = { user_id: "me", group_id: null }

describe("fromRows", () => {
  it("rebuilds habits with their kind fields and groups logs by day", () => {
    const store = fromRows(
      [
        { ...base, id: "a", name: "Baca", kind: "check", target: null, since: null, weekdays: [] },
        { ...base, id: "b", name: "Dzikir", kind: "count", target: 3, since: null, weekdays: [] },
        { ...base, id: "c", name: "Kamar", kind: "tasks", target: null, since: null, weekdays: [1, 3] },
        { ...base, id: "d", name: "Rokok", kind: "quit", target: null, since: "2026-12-20", weekdays: [] },
      ],
      [
        { habit_id: "a", day: "2026-12-27", value: 1 },
        { habit_id: "b", day: "2026-12-27", value: 2 },
      ]
    )
    expect(store.habits[1]).toEqual({ id: "b", name: "Dzikir", kind: "count", target: 3, ownerId: "me" })
    expect(store.habits[2]).toEqual({ id: "c", name: "Kamar", kind: "tasks", weekdays: [1, 3], ownerId: "me" })
    expect(store.habits[3]).toEqual({ id: "d", name: "Rokok", kind: "quit", since: "2026-12-20", ownerId: "me" })
    expect(store.logs).toEqual({ "2026-12-27": { a: 1, b: 2 } })
  })

  it("marks shared habits and groups with who made them", () => {
    const store = fromRows(
      [{ id: "s", user_id: "wife", group_id: "g1", name: "Baca bareng", kind: "check", target: null, since: null, weekdays: [] }],
      [],
      [{ id: "g1", name: "Keluarga", invite_code: "ABC12345", created_by: "me" }],
      "me"
    )
    expect(store.habits[0]).toEqual({ id: "s", name: "Baca bareng", kind: "check", ownerId: "wife", groupId: "g1" })
    expect(store.groups).toEqual([{ id: "g1", name: "Keluarga", inviteCode: "ABC12345", createdByMe: true }])
  })
})
