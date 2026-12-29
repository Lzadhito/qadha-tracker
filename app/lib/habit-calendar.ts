import { addDays, dayProgress, weekdayOf, type Habit, type HabitStore } from "~/lib/habits"
import { MONDAY_FIRST } from "~/lib/weekdays"
import { wibDateKey } from "~/lib/wib"

// What the calendar on the Habit page shows: how much of each day was done, over a week, a month or
// a year. Months are "yyyy-MM".

// 0 = nothing done .. 4 = everything that was due
export type DayLevel = 0 | 1 | 2 | 3 | 4

// The first day each habit counts: the day it was made, or an earlier one that has a mark (brought in
// from another app). Without this, a new habit would make every day before it look missed.
export function habitStarts(s: HabitStore): Map<string, string> {
  const starts = new Map<string, string>()
  for (const [day, values] of Object.entries(s.logs)) {
    for (const [id, value] of Object.entries(values)) {
      if (value > 0 && day < (starts.get(id) ?? "9999")) starts.set(id, day)
    }
  }
  const today = wibDateKey()
  for (const { id, createdOn } of s.habits) {
    const marked = starts.get(id)
    const made = createdOn ?? marked ?? today
    starts.set(id, marked && marked < made ? marked : made)
  }
  return starts
}

// Every habit that counted on a day, with how much of it was done (0 to 1).
export function habitsOnDay(s: HabitStore, starts: Map<string, string>, day: string): { habit: Habit; progress: number }[] {
  return s.habits.flatMap((habit) => {
    if (day < starts.get(habit.id)!) return []
    const progress = dayProgress({ habits: [habit], logs: s.logs }, day)
    return progress === undefined ? [] : [{ habit, progress }]
  })
}

// 0 to 1; undefined when nothing was due yet.
export function progressOn(s: HabitStore, starts: Map<string, string>, day: string): number | undefined {
  return dayProgress({ ...s, habits: s.habits.filter((h) => day >= starts.get(h.id)!) }, day)
}

// Anything done gets a colour, and only a complete day gets the last one.
export function levelOf(progress: number): DayLevel {
  if (progress <= 0) return 0
  if (progress >= 1 - 1e-9) return 4
  return (1 + Math.floor(progress * 3)) as DayLevel
}

export function addMonths(month: string, count: number): string {
  const [y, m] = month.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7)
}

export function daysOfMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: count }, (_, i) => addDays(`${month}-01`, i))
}

export function monthsOfYear(year: string): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`)
}

// The column (1 to 7) of a day in a week that starts on Monday.
export function columnOf(day: string): number {
  return MONDAY_FIRST.indexOf(weekdayOf(day)) + 1
}
