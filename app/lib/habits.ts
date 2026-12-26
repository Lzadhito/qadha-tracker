import type { Prayer } from "./queries/use-remaining"

// Pure habit logic. Days are WIB "yyyy-MM-dd" keys, like the rest of the app.

export interface Addiction {
  id: string
  name: string
  // first day of the current clean streak
  since: string
  // longest finished streak, in days
  best: number
}

export interface Room {
  id: string
  // left out for the built-in rooms, whose names are translated
  name?: string
}

export interface HabitDay {
  prayers: Prayer[] // prayed on time
  quran: number // pages
  book: number // pages
  rooms: string[] // ids of the rooms tidied
}

export interface HabitData {
  addictions: Addiction[]
  rooms: Room[]
  days: Record<string, HabitDay>
}

export const DAILY_HABITS = ["prayer", "quran", "book", "house"] as const
export type DailyHabit = (typeof DAILY_HABITS)[number]

export const EMPTY_DAY: HabitDay = { prayers: [], quran: 0, book: 0, rooms: [] }

export const DEFAULT_HABITS: HabitData = {
  addictions: [],
  rooms: [
    { id: "bedroom" },
    { id: "living" },
    { id: "kitchen" },
    { id: "bathroom" },
  ],
  days: {},
}

const DAY_MS = 24 * 60 * 60 * 1000
const toMs = (dateKey: string) => Date.parse(`${dateKey}T00:00:00Z`)

export function addDays(dateKey: string, days: number): string {
  return new Date(toMs(dateKey) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysFree(addiction: Addiction, today: string): number {
  return Math.max(0, Math.round((toMs(today) - toMs(addiction.since)) / DAY_MS))
}

export function relapse(addiction: Addiction, today: string): Addiction {
  return {
    ...addiction,
    since: today,
    best: Math.max(addiction.best, daysFree(addiction, today)),
  }
}

export function isDone(day: HabitDay | undefined, habit: DailyHabit): boolean {
  if (!day) return false
  switch (habit) {
    case "prayer":
      return day.prayers.length === 5
    case "quran":
      return day.quran > 0
    case "book":
      return day.book > 0
    case "house":
      return day.rooms.length > 0
  }
}

export function doneCount(day: HabitDay | undefined): number {
  return DAILY_HABITS.filter((habit) => isDone(day, habit)).length
}

// Consecutive done days up to today. Today not being done yet doesn't break the streak.
export function streak(
  days: HabitData["days"],
  habit: DailyHabit,
  today: string
): number {
  let key = isDone(days[today], habit) ? today : addDays(today, -1)
  let count = 0
  while (isDone(days[key], habit)) {
    count++
    key = addDays(key, -1)
  }
  return count
}

export function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item]
}

export function insertAt<T>(list: readonly T[], index: number, item: T): T[] {
  return [...list.slice(0, index), item, ...list.slice(index)]
}
