import { describe, expect, it } from "vitest"
import { fromRows } from "~/lib/habit-sync"

const base = { user_id: "me", group_id: null, details: {} }

describe("fromRows", () => {
  it("rebuilds habits with their kind fields and groups logs by day", () => {
    const store = fromRows({
      habits: [
        { ...base, id: "a", name: "Baca", kind: "check", target: null, since: null, weekdays: [] },
        { ...base, id: "b", name: "Dzikir", kind: "count", target: 3, since: null, weekdays: [] },
        { ...base, id: "c", name: "Kamar", kind: "tasks", target: null, since: null, weekdays: [1, 3] },
        { ...base, id: "d", name: "Rokok", kind: "quit", target: null, since: "2026-12-20", weekdays: [] },
      ],
      logs: [
        { habit_id: "a", day: "2026-12-27", value: 1 },
        { habit_id: "b", day: "2026-12-27", value: 2 },
      ],
    })
    expect(store.habits[1]).toEqual({ id: "b", name: "Dzikir", kind: "count", target: 3, ownerId: "me" })
    expect(store.habits[2]).toEqual({ id: "c", name: "Kamar", kind: "tasks", weekdays: [1, 3], ownerId: "me" })
    expect(store.habits[3]).toEqual({ id: "d", name: "Rokok", kind: "quit", since: "2026-12-20", ownerId: "me" })
    expect(store.logs).toEqual({ "2026-12-27": { a: 1, b: 2 } })
  })

  it("marks shared habits and groups with who made them and who is in them", () => {
    const store = fromRows(
      {
        habits: [
          { ...base, id: "s", user_id: "wife", group_id: "g1", name: "Baca bareng", kind: "check", target: null, since: null, weekdays: [] },
        ],
        logs: [],
        groups: [{ id: "g1", name: "Keluarga", invite_code: "ABC12345", created_by: "me" }],
        members: [
          { group_id: "g1", user_id: "me", name: null },
          { group_id: "g1", user_id: "wife", name: "Aisyah" },
          { group_id: "g2", user_id: "other", name: "Lain" },
        ],
      },
      "me"
    )
    expect(store.habits[0]).toEqual({ id: "s", name: "Baca bareng", kind: "check", ownerId: "wife", groupId: "g1" })
    expect(store.groups).toEqual([
      { id: "g1", name: "Keluarga", inviteCode: "ABC12345", createdByMe: true, members: [{ id: "me" }, { id: "wife", name: "Aisyah" }] },
    ])
  })

  it("keeps each member's own value apart when everyone does it themselves", () => {
    const day = "2026-12-27"
    const store = fromRows(
      {
        habits: [
          { ...base, id: "e", group_id: "g1", name: "Baca Quran", kind: "count", target: 2, since: null, weekdays: [], details: { unit: "halaman", each: true } },
        ],
        // A version of the app from before "each" may still write here
        logs: [{ habit_id: "e", day, value: 9 }],
        memberLogs: [
          { habit_id: "e", user_id: "me", day, value: 2 },
          { habit_id: "e", user_id: "wife", day, value: 1 },
        ],
      },
      "me"
    )
    expect(store.habits[0]).toMatchObject({ unit: "halaman", each: true })
    expect(store.logs).toEqual({ [day]: { e: 2 } })
    expect(store.others).toEqual({ wife: { [day]: { e: 1 } } })
  })

  it("reads each day from where it was written when sharing changed in between", () => {
    const shared = { ...base, id: "e", group_id: "g1", name: "Baca", kind: "check" as const, target: null, since: null, weekdays: [] }
    const store = fromRows(
      {
        habits: [{ ...shared, details: { each: true, past: [{ until: "2026-12-27", bits: [] }] } }],
        logs: [
          { habit_id: "e", day: "2026-12-26", value: 1 },
          { habit_id: "e", day: "2026-12-27", value: 1 },
        ],
        memberLogs: [{ habit_id: "e", user_id: "me", day: "2026-12-27", value: 0 }],
      },
      "me"
    )
    expect(store.logs).toEqual({ "2026-12-26": { e: 1 }, "2026-12-27": { e: 0 } })
  })
})

describe("the note to yourself", () => {
  it("is kept only for the member who wrote it", () => {
    const row = { ...base, id: "n", group_id: "g1", name: "Baca", kind: "check" as const, target: null, since: null, weekdays: [], details: { note: "Bangga!", noteSeen: true } }
    expect(fromRows({ habits: [row], logs: [] }, "me").habits[0]).toMatchObject({ note: "Bangga!", noteSeen: true })
    const theirs = fromRows({ habits: [row], logs: [] }, "wife").habits[0]
    expect(theirs).not.toHaveProperty("note")
    expect(theirs).not.toHaveProperty("noteSeen")
  })
})

describe("the note kept in its own table", () => {
  const row = { id: "h1", name: "Baca", kind: "check" as const, target: null, since: null, weekdays: [], user_id: "me", group_id: null, details: { note: "old" } }

  it("wins over what came with the habit, and empty means cleared", () => {
    expect(fromRows({ habits: [row], logs: [], notes: [{ habit_id: "h1", body: "new", seen: true }] }, "me").habits[0]).toMatchObject({ note: "new", noteSeen: true })
    expect(fromRows({ habits: [row], logs: [], notes: [{ habit_id: "h1", body: "", seen: false }] }, "me").habits[0]).not.toHaveProperty("note")
  })
})
