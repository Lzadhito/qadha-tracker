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
  // Changes the server does not have yet: "habit:<id>", "gone:<id>" or "log:<day>:<habit id>", each
  // with a token that changes on every edit, so an edit made while syncing is not taken as sent.
  pending?: Record<string, string>
  // The account this copy belongs to; unset until it first syncs.
  uid?: string
}

const KEY = "qadha:habits:v1"

function read(): HabitStore {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HabitStore>
      const saved = { habits: parsed.habits ?? [], logs: parsed.logs ?? {}, groups: parsed.groups ?? [] }
      // Copies from before changes were tracked: nothing says what was uploaded, so send it all.
      return { ...saved, pending: parsed.pending ?? allPending(saved), uid: parsed.uid }
    }
  } catch {
    // corrupt or unavailable storage: start empty rather than crash the page
  }
  return { habits: [], logs: {}, pending: {} }
}

function allPending(s: HabitStore): Record<string, string> {
  const keys = s.habits.map((h) => `habit:${h.id}`)
  for (const [day, values] of Object.entries(s.logs)) {
    for (const [id, value] of Object.entries(values)) if (value > 0) keys.push(`log:${day}:${id}`)
  }
  return Object.fromEntries(keys.map((key) => [key, "first"]))
}

// `current` is the truth; the signal only tells the screen. Solid applies signal writes later, so
// two changes in a row that read the signal would lose the first.
let current = read()
const [store, setStore] = createSignal<HabitStore>(current)

export function useHabitStore() {
  return store
}

// For code outside the screen.
export function currentHabits(): HabitStore {
  return current
}

let onChange: (() => void) | undefined

// One listener (the sync), called after every change made here.
export function onHabitsChanged(fn: () => void) {
  onChange = fn
}

function save(next: HabitStore) {
  current = next
  setStore(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // quota or private mode: the signal still holds the change for this visit
  }
}

// A change made here: saved at once and marked for upload.
function commit(next: HabitStore, changed: string) {
  save({ ...next, pending: { ...next.pending, [changed]: crypto.randomUUID() } })
  onChange?.()
}

// Marks `sent` as uploaded, except what was edited again meanwhile.
export function settlePending(sent: Record<string, string>) {
  const s = current
  const left = Object.entries(s.pending ?? {}).filter(([key, token]) => sent[key] !== token)
  save({ ...s, pending: Object.fromEntries(left) })
}

// Ties the copy to the signed-in account. Another account's copy is dropped, never uploaded.
export function claimHabits(uid: string) {
  const s = current
  if (s.uid === uid) return
  save(s.uid ? { habits: [], logs: {}, pending: {}, uid } : { ...s, uid })
}

// On sign-out: keep only what still has to be uploaded when the same account returns.
export function forgetSyncedHabits() {
  if (Object.keys(current.pending ?? {}).length === 0) save({ habits: [], logs: {}, pending: {} })
}

// The server's copy with this phone's unsent changes on top.
export function withPending(server: HabitStore, local: HabitStore): HabitStore {
  let habits = [...server.habits]
  let logs = { ...server.logs }
  for (const key of Object.keys(local.pending ?? {})) {
    const [kind, first, id] = key.split(":")
    if (kind === "gone") {
      habits = habits.filter((h) => h.id !== first)
      logs = withoutHabit(logs, first)
    } else if (kind === "habit") {
      const mine = local.habits.find((h) => h.id === first)
      if (!mine) continue
      habits = habits.some((h) => h.id === first)
        ? habits.map((h) => (h.id === first ? mine : h))
        : [...habits, mine]
    } else {
      logs[first] = { ...logs[first], [id]: valueOn(local, first, id) }
    }
  }
  return { ...server, habits, logs, pending: local.pending, uid: local.uid }
}

export function applyServerHabits(server: HabitStore) {
  save(withPending(server, current))
}

function withoutHabit(logs: HabitLogs, id: string): HabitLogs {
  const kept: HabitLogs = {}
  for (const [day, values] of Object.entries(logs)) {
    const rest = Object.fromEntries(Object.entries(values).filter(([habitId]) => habitId !== id))
    if (Object.keys(rest).length) kept[day] = rest
  }
  return kept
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
  commit({ ...current, habits: [...current.habits, habit] }, `habit:${habit.id}`)
  return habit
}

export function removeHabit(id: string) {
  const s = current
  const pending = Object.fromEntries(Object.entries(s.pending ?? {}).filter(([key]) => !key.endsWith(`:${id}`)))
  commit({ ...s, habits: s.habits.filter((h) => h.id !== id), logs: withoutHabit(s.logs, id), pending }, `gone:${id}`)
}

export function setValue(dateKey: string, habitId: string, value: number) {
  const s = current
  const day = { ...s.logs[dateKey], [habitId]: Math.max(0, value) }
  commit({ ...s, logs: { ...s.logs, [dateKey]: day } }, `log:${dateKey}:${habitId}`)
}

// A slip on a quit habit: the count starts again from today.
export function restartQuit(habitId: string, today = wibDateKey()) {
  const s = current
  commit(
    { ...s, habits: s.habits.map((h) => (h.id === habitId ? { ...h, since: today } : h)) },
    `habit:${habitId}`
  )
}
