import { createSignal } from "solid-js"
import { wibDateKey } from "~/lib/wib"

// Habits are free text. The kind decides how a day is marked:
// check: done or not, or a list of items to tick; count: a number reached per day;
// quit: days since the last slip; tasks: a chore for each weekday that has one.
export const HABIT_KINDS = ["check", "count", "quit", "tasks"] as const
export type HabitKind = (typeof HABIT_KINDS)[number]

export interface Habit {
  id: string
  name: string
  kind: HabitKind
  // count: how many per day
  target?: number
  // count: what is counted, such as "menit"
  unit?: string
  // check: things to tick off. The day's value then has one bit per item.
  items?: string[]
  // quit: dateKey the streak started (WIB)
  since?: string
  // Days it is due: 0 = Sunday .. 6 = Saturday (WIB). Missing or empty = every day, except for tasks.
  weekdays?: number[]
  // tasks: what to do on each weekday, and which member of the group does it
  chores?: Record<number, string>
  who?: Record<number, string>
  // shared: the group it belongs to; ownerId is the user who made it (missing = this phone's own)
  groupId?: string
  ownerId?: string
  // shared: true = every member does it themselves; otherwise once is enough for the whole group
  each?: boolean
}

export const MAX_ITEMS = 10

export interface HabitMember {
  id: string
  // Missing when the member joined before names were asked for
  name?: string
}

export interface HabitGroup {
  id: string
  name: string
  inviteCode: string
  createdByMe: boolean
  members?: HabitMember[]
}

// dateKey -> habit id -> value. A check or task is 1 when done; a count is the amount so far.
export type HabitLogs = Record<string, Record<string, number>>

export interface HabitStore {
  habits: Habit[]
  logs: HabitLogs
  groups?: HabitGroup[]
  // Today's values of the other members, by user id, for habits that each does themselves
  others?: Record<string, HabitLogs>
  // Changes the server does not have yet: "habit:<id>", "gone:<id>" or "log:<day>:<habit id>", each
  // with a token that changes on every edit, so an edit made while syncing is not taken as sent.
  pending?: Record<string, string>
  // The account this copy belongs to; unset until it first syncs.
  uid?: string
  // The server's copy was read at least once. Until then nothing here is known to be on the server.
  loaded?: boolean
}

const KEY = "qadha:habits:v1"

function read(): HabitStore {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HabitStore>
      const saved = { ...parsed, habits: parsed.habits ?? [], logs: parsed.logs ?? {}, groups: parsed.groups ?? [] }
      // Without a read from the server, nothing proves what was uploaded, so send it all.
      return { ...saved, pending: { ...(saved.loaded ? {} : allPending(saved)), ...parsed.pending } }
    }
  } catch {
    // corrupt or unavailable storage: start empty rather than crash the page
  }
  return { habits: [], logs: {}, pending: {} }
}

function allPending(s: HabitStore): Record<string, string> {
  const keys = s.habits.filter((h) => !h.ownerId || h.ownerId === s.uid).map((h) => `habit:${h.id}`)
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
  save({ ...withPending(server, current), loaded: true })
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
  const days = habit.weekdays ?? []
  if (habit.kind !== "tasks" && days.length === 0) return true
  return days.includes(weekdayOf(dateKey))
}

const allBits = (count: number) => 2 ** count - 1

export function isItemDone(value: number, index: number): boolean {
  return (value & (1 << index)) !== 0
}

export function toggleItem(value: number, index: number): number {
  return value ^ (1 << index)
}

// How much of the day is done, and out of what: 3 of 5 items, 10 of 20 minutes, 1 of 1.
export function amountOf(habit: Habit, value: number): { done: number; of: number } {
  if (habit.kind === "count") return { done: value, of: habit.target ?? 1 }
  if (habit.items?.length) {
    return { done: habit.items.filter((_, i) => isItemDone(value, i)).length, of: habit.items.length }
  }
  return { done: value >= 1 ? 1 : 0, of: 1 }
}

export function isDone(habit: Habit, value: number | undefined): boolean {
  const { done, of } = amountOf(habit, value ?? 0)
  return done >= of
}

// The value that means "done", for a habit marked with one tap.
export function fullValue(habit: Habit): number {
  if (habit.kind === "count") return habit.target ?? 1
  return habit.items?.length ? allBits(habit.items.length) : 1
}

// 0 to 1 over everything due that day; undefined when nothing is.
export function dayProgress(s: HabitStore, dateKey: string): number | undefined {
  const due = s.habits.filter((h) => h.kind !== "quit" && isDue(h, dateKey))
  if (due.length === 0) return undefined
  const parts = due.map((h) => {
    const { done, of } = amountOf(h, valueOn(s, dateKey, h.id))
    return Math.min(1, done / of)
  })
  return parts.reduce((sum, part) => sum + part, 0) / due.length
}

// The chore for a day. Habits from before chores had their own text use the habit's name.
export function choreOn(habit: Habit, dateKey: string): string {
  return habit.chores?.[weekdayOf(dateKey)] ?? habit.name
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

export type NewHabit = Omit<Habit, "id" | "ownerId">

// Only the fields the kind uses, cleaned up.
function tidy(input: NewHabit, today: string): NewHabit {
  const { kind, groupId } = input
  const days = [...new Set(input.weekdays ?? [])].sort()
  const items = (input.items ?? []).map((item) => item.trim()).filter(Boolean).slice(0, MAX_ITEMS)
  const unit = input.unit?.trim()
  const chores = Object.fromEntries(
    Object.entries(input.chores ?? {}).flatMap(([day, text]) => (text.trim() ? [[day, text.trim()]] : []))
  )
  const who = Object.fromEntries(Object.entries(input.who ?? {}).filter(([day]) => chores[day]))
  return {
    name: input.name.trim(),
    kind,
    ...(kind === "count" ? { target: Math.max(1, Math.floor(input.target ?? 1)) } : {}),
    ...(kind === "count" && unit ? { unit } : {}),
    ...(kind === "check" && items.length > 0 ? { items } : {}),
    ...(kind === "quit" ? { since: input.since && input.since < today ? input.since : today } : {}),
    ...(kind === "tasks"
      ? Object.keys(chores).length > 0
        ? { weekdays: Object.keys(chores).map(Number), chores, ...(groupId && !input.each ? { who } : {}) }
        : { weekdays: days }
      : kind !== "quit" && days.length > 0 && days.length < 7
        ? { weekdays: days }
        : {}),
    ...(groupId ? { groupId } : {}),
    ...(groupId && input.each && kind !== "quit" ? { each: true } : {}),
  }
}

export function addHabit(input: NewHabit, today = wibDateKey()): Habit {
  const habit: Habit = { id: crypto.randomUUID(), ...tidy(input, today) }
  commit({ ...current, habits: [...current.habits, habit] }, `habit:${habit.id}`)
  return habit
}

export function updateHabit(id: string, change: Partial<NewHabit>, today = wibDateKey()) {
  const s = current
  const habits = s.habits.map((h) =>
    h.id === id ? { id, ...(h.ownerId ? { ownerId: h.ownerId } : {}), ...tidy({ ...h, ...change }, today) } : h
  )
  commit({ ...s, habits }, `habit:${id}`)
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

// A slip on a quit habit: the count starts again from today, or from `since` to take that back.
export function restartQuit(habitId: string, since = wibDateKey()) {
  updateHabit(habitId, { since })
}
