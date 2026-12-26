import { describe, expect, it } from "vitest"
import {
  addDays,
  daysFree,
  doneCount,
  EMPTY_DAY,
  relapse,
  streak,
  toggle,
  type HabitDay,
} from "./habits"

const read = (quran: number): HabitDay => ({ ...EMPTY_DAY, quran })

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29")
  })
})

describe("addiction-free days", () => {
  const smoking = { id: "a", name: "Smoking", since: "2026-12-16", best: 4 }

  it("counts from the start day", () => {
    expect(daysFree(smoking, "2026-12-16")).toBe(0)
    expect(daysFree(smoking, "2026-12-26")).toBe(10)
  })

  it("never goes negative", () => {
    expect(daysFree(smoking, "2026-12-01")).toBe(0)
  })

  it("restarts on relapse and keeps the longest streak", () => {
    const after = relapse(smoking, "2026-12-26")
    expect(after).toMatchObject({ since: "2026-12-26", best: 10 })
    expect(relapse(after, "2026-12-28").best).toBe(10)
  })
})

describe("streak", () => {
  it("does not break while today is still open", () => {
    const days = { "2026-12-24": read(1), "2026-12-25": read(2) }
    expect(streak(days, "quran", "2026-12-26")).toBe(2)
  })

  it("includes today once done, and stops at a gap", () => {
    const days = {
      "2026-12-23": read(1),
      "2026-12-25": read(1),
      "2026-12-26": read(1),
    }
    expect(streak(days, "quran", "2026-12-26")).toBe(2)
  })

  it("is zero after a missed day", () => {
    expect(streak({ "2026-12-24": read(1) }, "quran", "2026-12-26")).toBe(0)
  })

  it("needs all five prayers on time", () => {
    const four: HabitDay = {
      ...EMPTY_DAY,
      prayers: ["subuh", "zuhur", "asar", "maghrib"],
    }
    const five: HabitDay = { ...four, prayers: [...four.prayers, "isya"] }
    expect(streak({ "2026-12-26": four }, "prayer", "2026-12-26")).toBe(0)
    expect(streak({ "2026-12-26": five }, "prayer", "2026-12-26")).toBe(1)
  })
})

it("doneCount counts the daily habits", () => {
  expect(doneCount(undefined)).toBe(0)
  expect(doneCount({ ...EMPTY_DAY, book: 3, rooms: ["kitchen"] })).toBe(2)
})

it("toggle adds then removes", () => {
  expect(toggle(["a"], "b")).toEqual(["a", "b"])
  expect(toggle(["a", "b"], "a")).toEqual(["b"])
})
