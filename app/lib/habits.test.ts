import { describe, expect, it } from "vitest"
import {
  addDays,
  addHabit,
  daysTogether,
  amountOf,
  asksReflection,
  choreOn,
  cleanDays,
  currentHabits,
  dayProgress,
  earnedNote,
  daysBetween,
  fullValue,
  habitOn,
  isDue,
  isDone,
  keptForMonth,
  reflectionsOf,
  removeHabit,
  restartQuit,
  setReflection,
  setValue,
  settlePending,
  streakOf,
  toggleItem,
  updateHabit,
  valueOn,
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

  describe("editing", () => {
    const yesterday = "2026-12-26"
    const add = (input: Parameters<typeof addHabit>[0]) => {
      const { id } = addHabit(input, yesterday)
      const get = () => currentHabits().habits.find((h) => h.id === id)!
      return { id, get, value: (day = today) => valueOn(currentHabits(), day, id) }
    }

    it("leaves history alone when only the name changes", () => {
      const { id, get } = add({ name: "Baca", kind: "count", target: 2 })
      updateHabit(id, { name: "Baca buku", unit: "halaman" }, today)
      expect(get()).toEqual({ id, name: "Baca buku", kind: "count", target: 2, unit: "halaman" })
    })

    it("keeps finished days finished after the target goes up", () => {
      const { id, get } = add({ name: "Baca", kind: "count", target: 2 })
      setValue(yesterday, id, 2)
      setValue(today, id, 2)
      updateHabit(id, { target: 5 }, today)
      expect(isDone(habitOn(get(), yesterday), 2)).toBe(true)
      expect(isDone(habitOn(get(), today), 2)).toBe(false)
      expect(streakOf(currentHabits(), get(), today)).toBe(1)
      // A second edit the same day still remembers what yesterday asked for
      updateHabit(id, { target: 9 }, today)
      expect(get().past).toEqual([{ until: today, target: 2 }])
    })

    it("keeps an item's marks with it when another is removed or added", () => {
      const { id, get, value } = add({ name: "Dzikir", kind: "check", items: ["a", "b", "c"] })
      setValue(yesterday, id, 0b111)
      setValue(today, id, 0b101)
      updateHabit(id, { items: ["b", "c", "d"], bits: [1, 2, -1] }, today)
      expect(get()).toMatchObject({ items: ["b", "c", "d"], bits: [1, 2, 3] })
      expect(value()).toBe(0b100) // only c
      expect(value(yesterday)).toBe(0b111)
      expect(streakOf(currentHabits(), get(), today)).toBe(1)
      expect(isDone(get(), fullValue(get()))).toBe(true)
    })

    it("turns one tick into a list and back", () => {
      const { id, get, value } = add({ name: "Dzikir", kind: "check" })
      setValue(yesterday, id, 1)
      setValue(today, id, 1)
      updateHabit(id, { items: ["a", "b"], bits: [-1, -1] }, today)
      expect(amountOf(get(), value())).toEqual({ done: 0, of: 2 })
      expect(streakOf(currentHabits(), get(), today)).toBe(1)
      setValue(today, id, fullValue(get()))
      updateHabit(id, { items: [], bits: [] }, today)
      expect(value()).toBe(1)
      expect(get().items).toBeUndefined()
      expect(streakOf(currentHabits(), get(), today)).toBe(2)
    })

    it("does not count days that were not due before", () => {
      const { id, get } = add({ name: "Puasa", kind: "check", weekdays: [1] })
      updateHabit(id, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, today)
      expect(isDue(get(), yesterday)).toBe(false) // Saturday
      expect(isDue(get(), today)).toBe(true)
    })

    it("sends today's mark again when the way of sharing changes", () => {
      const { id, get } = add({ name: "Baca", kind: "check" })
      setValue(today, id, 1)
      settlePending({ ...currentHabits().pending })
      updateHabit(id, { groupId: "g1", each: true }, today)
      expect(Object.keys(currentHabits().pending!)).toEqual([`habit:${id}`, `log:${today}:${id}`])
      expect(habitOn(get(), yesterday).each).toBeFalsy()
    })
  })

  describe("reflections", () => {
    it("asks when a change finishes the day, once a day, and only where switched on", () => {
      const book = addHabit({ name: "Baca", kind: "count", target: 10, reflect: true }, today)
      const water = addHabit({ name: "Air", kind: "count", target: 10 }, today)
      const asks = (habit: Habit, next: number) => asksReflection(currentHabits(), habit, today, next)
      expect([asks(book, 9), asks(book, 10), asks(water, 10)]).toEqual([false, true, false])
      setValue(today, book.id, 10)
      expect(asks(book, 11)).toBe(false)
      setValue(today, book.id, 0)
      setReflection(today, book.id, "  Sabar  ")
      expect(asks(book, 10)).toBe(false)
      expect(reflectionsOf(currentHabits(), book.id)).toEqual([{ day: today, text: "Sabar" }])
    })

    it("keeps unsent ones over the server's copy, and drops them with the habit", () => {
      const { id } = addHabit({ name: "Baca", kind: "check", reflect: true }, today)
      setReflection(today, id, "baru")
      const server = { habits: [], logs: {}, reflections: { [today]: { [id]: "lama" }, "2020-01-01": { [id]: "dulu" } } }
      expect(reflectionsOf(withPending(server, currentHabits()), id).map((r) => r.text)).toEqual(["baru", "dulu"])
      removeHabit(id)
      expect(reflectionsOf(currentHabits(), id)).toEqual([])
      expect(Object.keys(currentHabits().pending!).filter((key) => key.includes(id))).toEqual([`gone:${id}`])
    })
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

describe("the note to yourself", () => {
  const today = "2026-12-30"
  // Done on the last `days` days, today included
  const lastDays = (id: string, days: number, end = today) =>
    store(Object.fromEntries(Array.from({ length: days }, (_, i) => [addDays(end, -i), { [id]: 1 }])))

  it("is earned after 30 days without a miss", () => {
    expect(keptForMonth(lastDays("a", 29), check, today)).toBe(false)
    expect(keptForMonth(lastDays("a", 30), check, today)).toBe(true)
    // Today is not over yet
    expect(keptForMonth(lastDays("a", 30, "2026-12-29"), check, today)).toBe(true)
    const missed = lastDays("a", 40)
    delete missed.logs["2026-12-15"]
    expect(keptForMonth(missed, check, today)).toBe(false)
  })

  it("counts a month, not 30 times, for a weekly habit", () => {
    const mondays = (days: string[]) => store(Object.fromEntries(days.map((day) => [day, { c: 1 }])))
    const all = ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]
    expect(keptForMonth(mondays(all), chores, "2026-12-28")).toBe(false)
    expect(keptForMonth(mondays(all), chores, "2026-12-29")).toBe(true)
    expect(keptForMonth(mondays(all.filter((day) => day !== "2026-12-14")), chores, "2026-12-29")).toBe(false)
  })

  it("counts the days free for a quit habit", () => {
    const quit = (since: string): Habit => ({ id: "q", name: "Rokok", kind: "quit", since })
    expect(keptForMonth(store({}), quit("2026-12-01"), today)).toBe(false)
    expect(keptForMonth(store({}), quit("2026-11-30"), today)).toBe(true)
  })

  it("stays once read, also after a miss, and goes when it is emptied", () => {
    const { id } = addHabit({ name: "Baca", kind: "check", note: "  Bangga!  " }, today)
    const get = () => currentHabits().habits.find((h) => h.id === id)!
    expect(get().note).toBe("Bangga!")
    expect(earnedNote(currentHabits(), get(), today)).toBeUndefined()
    updateHabit(id, { noteSeen: true }, today)
    updateHabit(id, { name: "Baca buku" }, today)
    expect(earnedNote(currentHabits(), get(), today)).toBe("Bangga!")
    updateHabit(id, { note: " " }, today)
    // Kept as empty, which tells the server to clear its copy
    expect(get().note).toBe("")
    expect(get()).not.toHaveProperty("noteSeen")
  })
})

describe("days together", () => {
  const group = { id: "g1", name: "Quran", inviteCode: "A", createdByMe: true, members: [{ id: "me" }, { id: "rani" }, { id: "fajar" }] }
  const habit = { id: "h1", name: "Baca", kind: "count" as const, target: 2, groupId: "g1", each: true }
  const store = {
    habits: [habit],
    logs: { "2027-01-01": { h1: 2 }, "2027-01-02": { h1: 2 } },
    others: {
      rani: { "2027-01-01": { h1: 2 }, "2027-01-02": { h1: 1 }, "2027-01-03": { h1: 2 } },
      fajar: { "2027-01-03": { h1: 3 } },
      gone: { "2027-01-02": { h1: 2 } },
    },
  }
  const days = ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]

  it("counts a day when two members finished, with or without this user", () => {
    expect(daysTogether(store, group, days, "me")).toEqual(["2027-01-01", "2027-01-03"])
  })

  it("is the same for every member", () => {
    const ranis = { habits: [habit], logs: store.others.rani, others: { me: store.logs, fajar: store.others.fajar } }
    expect(daysTogether(ranis, group, days, "rani")).toEqual(daysTogether(store, group, days, "me"))
  })

  it("leaves out habits done once for everyone", () => {
    expect(daysTogether({ ...store, habits: [{ ...habit, each: false }] }, group, days, "me")).toEqual([])
  })
})
