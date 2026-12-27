import { createSignal } from "solid-js"
import { wibDateKey } from "~/lib/wib"

// Habits are free text. The kind decides how a day is marked:
// check: done or not; count: a number reached per day; quit: days since the last slip;
// tasks: a chore due only on some weekdays.
export const HABIT_KINDS = ["check", "count", "quit", "tasks"] as const
export type HabitKind = (typeof HABIT_KINDS)[number]

export interface Habit {
  id: string
  name: string
  kind: HabitKind
  // count: how many per day
  target?: number
  // quit: dateKey the streak started (WIB)
  since?: string
  // tasks: 0 = Sunday .. 6 = Saturday (WIB)
  weekdays?: number[]
  // shared: the group it belongs to; ownerId is the user who made it (missing = this phone's own)
  groupId?: string
  ownerId?: string
}

export interface HabitGroup {
  id: string
  name: string
  inviteCode: string
  createdByMe: boolean
}

// dateKey -> habit id -> value. A check or task is 1 when done; a count is the amount so far.
export type HabitLogs = Record<string, Record<string, number>>

export interface HabitStore {
  habits: Habit[]
  logs: HabitLogs
  groups?: HabitGroup[]
}

const KEY = "qadha:habits:v1"

function read(): HabitStore {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HabitStore>
      return { habits: parsed.habits ?? [], logs: parsed.logs ?? {}, groups: parsed.groups ?? [] }
    }
  } catch {
    // corrupt or unavailable storage: start empty rather than crash the page
  }
  return { habits: [], logs: {} }
}

const [store, setStore] = createSignal<HabitStore>(read())

export function useHabitStore() {
  return store
}

let onChange: (() => void) | undefined

// One listener (the sync). Called after every change, not for the first load.
export function onHabitsChanged(fn: () => void) {
  onChange = fn
}

// Replaces everything, used when the server copy is loaded.
export function replaceHabits(next: HabitStore) {
  commit(next, false)
}

function commit(next: HabitStore, notify = true) {
  setStore(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // quota or private mode: the signal still holds the change for this visit
  }
  if (notify) onChange?.()
}

// Day arithmetic on yyyy-MM-dd keys, done in UTC so the device timezone does not matter.
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  const ms = (key: string) => {
    const [y, m, d] = key.split("-").map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((ms(to) - ms(from)) / 86_400_000)
}

// 0 = Sunday .. 6 = Saturday, for the WIB day.
export function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function isDue(habit: Habit, dateKey: string): boolean {
  if (habit.kind !== "tasks") return true
  return (habit.weekdays ?? []).includes(weekdayOf(dateKey))
}

export function isDone(habit: Habit, value: number | undefined): boolean {
  if (habit.kind === "count") return (value ?? 0) >= (habit.target ?? 1)
  return (value ?? 0) >= 1
}

export function valueOn(s: HabitStore, dateKey: string, habitId: string): number {
  return s.logs[dateKey]?.[habitId] ?? 0
}

// Consecutive due days done, ending today. Today does not break a streak until it is over,
// so a day still in progress counts from yesterday.
export function streakOf(s: HabitStore, habit: Habit, today: string): number {
  let count = 0
  let day = today
  if (!isDone(habit, valueOn(s, today, habit.id)) && isDue(habit, today)) day = addDays(today, -1)
  for (let i = 0; i < 366; i++) {
    if (isDue(habit, day)) {
      if (!isDone(habit, valueOn(s, day, habit.id))) break
      count++
    }
    day = addDays(day, -1)
  }
  return count
}

// Days since the streak started; 0 on the day it started.
export function cleanDays(habit: Habit, today: string): number {
  return habit.since ? Math.max(0, daysBetween(habit.since, today)) : 0
}

export interface NewHabit {
  name: string
  kind: HabitKind
  target?: number
  weekdays?: number[]
  groupId?: string
}

export function addHabit(input: NewHabit, today = wibDateKey()): Habit {
  const habit: Habit = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    kind: input.kind,
    ...(input.kind === "count" ? { target: Math.max(1, Math.floor(input.target ?? 1)) } : {}),
    ...(input.kind === "quit" ? { since: today } : {}),
    ...(input.kind === "tasks" ? { weekdays: [...new Set(input.weekdays ?? [])].sort() } : {}),
    ...(input.groupId ? { groupId: input.groupId } : {}),
  }
  commit({ ...store(), habits: [...store().habits, habit] })
  return habit
}

export function removeHabit(id: string) {
  const s = store()
  const logs: HabitLogs = {}
  for (const [key, day] of Object.entries(s.logs)) {
    const { [id]: _gone, ...rest } = day
    if (Object.keys(rest).length) logs[key] = rest
  }
  commit({ habits: s.habits.filter((h) => h.id !== id), logs })
}

export function setValue(dateKey: string, habitId: string, value: number) {
  const s = store()
  const day = { ...s.logs[dateKey], [habitId]: Math.max(0, value) }
  commit({ ...s, logs: { ...s.logs, [dateKey]: day } })
}

// A slip on a quit habit: the count starts again from today.
export function restartQuit(habitId: string, today = wibDateKey()) {
  const s = store()
  commit({
    ...s,
    habits: s.habits.map((h) => (h.id === habitId ? { ...h, since: today } : h)),
  })
}
