import { createSignal } from "solid-js"
import { wibDateKey } from "~/lib/wib"

// Habits are free text. The kind decides how a day is marked:
// check: done or not, or a list of items to tick; count: a number reached per day;
// quit: days since the last slip; tasks: a chore for each weekday that has one.
export const HABIT_KINDS = ["check", "count", "quit", "tasks"] as const
export type HabitKind = (typeof HABIT_KINDS)[number]

// What another app fills in: workouts in Side Quest, vocabulary and sirah in Nafahat.
export type AppLink = "workout" | "nafahat"
// Everything that is not ticked by hand. Qadha is ticked by what is logged on the qadha page.
export type HabitLink = AppLink | "qadha"
// Nafahat had a habit for each at first. joinLearning() turns those into the one there is now.
type OldLink = "arabic" | "sirah"
const isOldLink = (link: Habit["link"]): link is OldLink => link === "arabic" || link === "sirah"
const OLD_LEARNING_NAMES = ["Learn Arabic", "Learn sirah", "Belajar bahasa Arab", "Belajar sirah"]

export function linkOf(habit: Pick<Habit, "link">): HabitLink | undefined {
  return isOldLink(habit.link) ? "nafahat" : habit.link
}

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
  // The bit of each item, once a list was edited; missing = the item's place in the list. An item
  // keeps its bit when others are removed, so a day's marks stay with the right items.
  bits?: number[]
  // check without items: the app that marks the days, which cannot be done by hand (see habit-links.ts and qadha-habit.ts)
  link?: HabitLink | OldLink
  // check and count: ask what was learned once the day is done
  reflect?: boolean
  // qadha: the day nothing was left to make up; it is not due from then on
  paidOff?: string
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
  // The day it was made (WIB), from the server; missing until it first syncs
  createdOn?: string
  // shared: true = every member does it themselves; otherwise once is enough for the whole group
  each?: boolean
  // The owner's words to themselves, shown after a month of keeping the habit up; noteSeen once read
  note?: string
  noteSeen?: boolean
  // What the habit asked for before it was edited, oldest first
  past?: PastRules[]
}

// Everything that decides whether a day was due and done. Days before `until` keep these, so making
// a habit harder does not undo the days that were already complete.
export interface PastRules extends Pick<Habit, "target" | "bits" | "weekdays" | "each"> {
  until: string
}

// The database holds 4000 bytes of details per habit.
const MAX_PAST = 20

export const MAX_ITEMS = 10
export const MAX_NOTE = 280
const NOTE_DAYS = 30
export const MAX_REFLECTION = 2000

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
// dateKey -> habit id -> what this user wrote that day; empty = cleared
export type HabitReflections = Record<string, Record<string, string>>

// One tap to a friend who finished a shared habit
export interface Cheer {
  day: string
  habitId: string
  from: string
  to: string
}

export interface HabitStore {
  // Today's and yesterday's, sent and received; missing until the server can keep them
  cheers?: Cheer[]
  habits: Habit[]
  logs: HabitLogs
  // This user's own; never shown to a group
  reflections?: HabitReflections
  groups?: HabitGroup[]
  // Today's values of the other members, by user id, for habits that each does themselves
  others?: Record<string, HabitLogs>
  // Changes the server does not have yet: "habit:<id>", "gone:<id>", "log:<day>:<habit id>" or
  // "reflection:<day>:<habit id>", each with a token that changes on every edit, so an edit made while syncing is not taken as sent.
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
  for (const [day, texts] of Object.entries(s.reflections ?? {})) {
    for (const id of Object.keys(texts)) keys.push(`reflection:${day}:${id}`)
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
function commit(next: HabitStore, ...changed: string[]) {
  const tokens = Object.fromEntries(changed.map((key) => [key, crypto.randomUUID()]))
  save({ ...next, pending: { ...next.pending, ...tokens } })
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
  let reflections = { ...server.reflections }
  for (const key of Object.keys(local.pending ?? {})) {
    const [kind, first, id] = key.split(":")
    if (kind === "gone") {
      habits = habits.filter((h) => h.id !== first)
      logs = withoutHabit(logs, first)
      reflections = withoutHabit(reflections, first)
    } else if (kind === "habit") {
      const mine = local.habits.find((h) => h.id === first)
      if (!mine) continue
      habits = habits.some((h) => h.id === first)
        ? habits.map((h) => (h.id === first ? mine : h))
        : [...habits, mine]
    } else if (kind === "cheer") {
      continue
    } else if (kind === "reflection") {
      reflections[first] = { ...reflections[first], [id]: reflectionOn(local, first, id) }
    } else {
      logs[first] = { ...logs[first], [id]: valueOn(local, first, id) }
    }
  }
  // Cheers still waiting to be sent
  const waiting = (local.cheers ?? []).filter((c) => local.pending?.[cheerKey(c)] && !server.cheers?.some((s) => cheerKey(s) === cheerKey(c)))
  const cheers = server.cheers && [...server.cheers, ...waiting]
  return { ...server, habits, logs, reflections, ...(cheers ? { cheers } : {}), pending: local.pending, uid: local.uid }
}

export function applyServerHabits(server: HabitStore) {
  save({ ...withPending(server, current), loaded: true })
}

function withoutHabit<Value>(byDay: Record<string, Record<string, Value>>, id: string): Record<string, Record<string, Value>> {
  const kept: Record<string, Record<string, Value>> = {}
  for (const [day, values] of Object.entries(byDay)) {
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

// The habit with the rules it had on a day.
export function habitOn(habit: Habit, dateKey: string): Habit {
  const rules = habit.past?.find((past) => dateKey < past.until)
  if (!rules) return habit
  return { ...habit, target: rules.target, bits: rules.bits, weekdays: rules.weekdays, each: rules.each }
}

export function isDue(habit: Habit, dateKey: string): boolean {
  if (habit.paidOff && dateKey >= habit.paidOff) return false
  const days = habitOn(habit, dateKey).weekdays ?? []
  if (habit.kind !== "tasks" && days.length === 0) return true
  return days.includes(weekdayOf(dateKey))
}

// Whether a day counts for a habit: it is due, or another app reported it done on a day off.
export function countsOn(s: HabitStore, habit: Habit, dateKey: string): boolean {
  return isDue(habit, dateKey) || (!!habit.link && valueOn(s, dateKey, habit.id) > 0)
}

export function itemBits(habit: Pick<Habit, "items" | "bits">): number[] {
  return habit.bits ?? (habit.items ?? []).map((_, index) => index)
}

const maskOf = (bits: number[]) => bits.reduce((mask, bit) => mask | (1 << bit), 0)

export function isItemDone(value: number, bit: number): boolean {
  return (value & (1 << bit)) !== 0
}

export function toggleItem(value: number, bit: number): number {
  return value ^ (1 << bit)
}

// How much of the day is done, and out of what: 3 of 5 items, 10 of 20 minutes, 1 of 1.
export function amountOf(habit: Habit, value: number): { done: number; of: number } {
  if (habit.kind === "count") return { done: value, of: habit.target ?? 1 }
  const bits = itemBits(habit)
  if (bits.length > 0) return { done: bits.filter((bit) => isItemDone(value, bit)).length, of: bits.length }
  return { done: value >= 1 ? 1 : 0, of: 1 }
}

export function isDone(habit: Habit, value: number | undefined): boolean {
  const { done, of } = amountOf(habit, value ?? 0)
  return done >= of
}

// The value that means "done", for a habit marked with one tap.
export function fullValue(habit: Habit): number {
  if (habit.kind === "count") return habit.target ?? 1
  return maskOf(itemBits(habit)) || 1
}

// 0 to 1 over everything due that day; undefined when nothing is.
export function dayProgress(s: HabitStore, dateKey: string): number | undefined {
  const due = s.habits.filter((h) => h.kind !== "quit" && countsOn(s, h, dateKey))
  if (due.length === 0) return undefined
  const parts = due.map((h) => {
    const { done, of } = amountOf(habitOn(h, dateKey), valueOn(s, dateKey, h.id))
    return Math.min(1, done / of)
  })
  return parts.reduce((sum, part) => sum + part, 0) / due.length
}

// The chores to start from when editing. Habits from before each day had its own text use the name.
export function startingChores(habit: Habit): Record<number, string> {
  return habit.chores ?? Object.fromEntries((habit.weekdays ?? []).map((day) => [day, habit.name]))
}

// The chore for a day. Habits from before chores had their own text use the habit's name.
export function choreOn(habit: Habit, dateKey: string): string {
  return habit.chores?.[weekdayOf(dateKey)] ?? habit.name
}

export function valueOn(s: HabitStore, dateKey: string, habitId: string): number {
  return s.logs[dateKey]?.[habitId] ?? 0
}

export function reflectionOn(s: HabitStore, dateKey: string, habitId: string): string {
  return s.reflections?.[dateKey]?.[habitId] ?? ""
}

// Everything written about a habit, newest first.
export function reflectionsOf(s: HabitStore, habitId: string): { day: string; text: string }[] {
  return Object.keys(s.reflections ?? {})
    .sort()
    .reverse()
    .map((day) => ({ day, text: reflectionOn(s, day, habitId) }))
    .filter(({ text }) => text)
}

// Whether to ask what was learned: this change finishes the day, and nothing was written yet.
export function asksReflection(s: HabitStore, habit: Habit, dateKey: string, next: number): boolean {
  return (
    !!habit.reflect &&
    !isDone(habit, valueOn(s, dateKey, habit.id)) &&
    isDone(habit, next) &&
    !reflectionOn(s, dateKey, habit.id)
  )
}

// Whether a member finished their own part of a shared habit that day. `me` is this user.
export function memberDone(s: HabitStore, habit: Habit, dateKey: string, member: string, me: string | undefined): boolean {
  const logs = member === me ? s.logs : s.others?.[member]
  return isDone(habitOn(habit, dateKey), logs?.[dateKey]?.[habit.id])
}

// The days of a group's month or week that count as done together: at least two of its members
// finished the same habit. Only habits each does themselves, and a missed day takes nothing away.
export function daysTogether(s: HabitStore, group: HabitGroup, days: string[], me: string | undefined): string[] {
  const habits = s.habits.filter((h) => h.groupId === group.id)
  return days.filter((day) =>
    habits.some(
      (habit) =>
        !!habitOn(habit, day).each && (group.members ?? []).filter((m) => memberDone(s, habit, day, m.id, me)).length >= 2
    )
  )
}

// Consecutive due days done, ending today, and the first of them. Today does not break a streak
// until it is over, so a day still in progress counts from yesterday.
function streak(s: HabitStore, habit: Habit, today: string): { count: number; first?: string; end: string } {
  const doneOn = (dateKey: string) => isDone(habitOn(habit, dateKey), valueOn(s, dateKey, habit.id))
  let count = 0
  let first: string | undefined
  const end = !doneOn(today) && isDue(habit, today) ? addDays(today, -1) : today
  let day = end
  for (let i = 0; i < 366; i++) {
    if (countsOn(s, habit, day)) {
      if (!doneOn(day)) break
      count++
      first = day
    }
    day = addDays(day, -1)
  }
  return { count, first, end }
}

export function streakOf(s: HabitStore, habit: Habit, today: string): number {
  return streak(s, habit, today).count
}

// Days since the streak started; 0 on the day it started.
export function cleanDays(habit: Habit, today: string): number {
  return habit.since ? Math.max(0, daysBetween(habit.since, today)) : 0
}

// Whether the habit was kept up for a month: 30 days in which no due day was missed, however few of
// them were due.
export function keptForMonth(s: HabitStore, habit: Habit, today: string): boolean {
  if (habit.kind === "quit") return cleanDays(habit, today) >= NOTE_DAYS
  const { first, end } = streak(s, habit, today)
  return !!first && daysBetween(first, end) + 1 >= NOTE_DAYS
}

// The note, once it was earned. A streak that breaks later does not hide it again.
export function earnedNote(s: HabitStore, habit: Habit, today: string): string | undefined {
  return habit.note && (habit.noteSeen || keptForMonth(s, habit, today)) ? habit.note : undefined
}

// In `bits`, -1 is an item that has none yet.
export type NewHabit = Omit<Habit, "id" | "ownerId" | "createdOn" | "past">

// Gives new items a bit that is not in `taken`, the ones that already meant something.
function assignBits(wanted: (number | undefined)[], taken: number[]): number[] {
  const used = new Set([...taken, ...wanted])
  let free = 0
  return wanted.map((bit) => {
    if (bit !== undefined && bit >= 0) return bit
    while (used.has(free)) free++
    used.add(free)
    return free
  })
}

// Only the fields the kind uses, cleaned up.
function tidy(input: NewHabit, today: string, taken: number[] = []): NewHabit {
  const { kind, groupId } = input
  const days = [...new Set(input.weekdays ?? [])].sort()
  const rows = (input.items ?? [])
    .map((item, i) => ({ text: item.trim(), bit: input.bits?.[i] }))
    .filter((row) => row.text)
    .slice(0, MAX_ITEMS)
  const items = rows.map((row) => row.text)
  const bits = assignBits(rows.map((row) => row.bit), taken)
  const unit = input.unit?.trim()
  const note = input.note?.trim()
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
    ...(kind === "check" && bits.some((bit, i) => bit !== i) ? { bits } : {}),
    ...(kind === "check" && items.length === 0 && input.link ? { link: input.link } : {}),
    ...(input.link === "qadha" && input.paidOff ? { paidOff: input.paidOff } : {}),
    ...((kind === "check" || kind === "count") && input.reflect ? { reflect: true } : {}),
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
    ...(note ? { note, ...(input.noteSeen ? { noteSeen: true } : {}) } : {}),
  }
}

export function addHabit(input: NewHabit, today = wibDateKey(), id: string = crypto.randomUUID()): Habit {
  const habit: Habit = { id, ...tidy(input, today) }
  commit({ ...current, habits: [...current.habits, habit] }, `habit:${habit.id}`)
  return habit
}

function rulesOf(habit: Habit): Omit<PastRules, "until"> {
  const { kind, target, weekdays, each } = habit
  return {
    ...(kind === "count" ? { target } : {}),
    ...(kind === "check" ? { bits: itemBits(habit) } : {}),
    ...(weekdays?.length ? { weekdays } : {}),
    ...(each ? { each } : {}),
  }
}

// Days before today keep the rules they were done under; today follows the new ones.
export function updateHabit(id: string, change: Partial<NewHabit>, today = wibDateKey()) {
  const s = current
  const old = s.habits.find((h) => h.id === id)
  if (!old) return
  const oldBits = itemBits(old)
  // A plain habit's "done" is bit 0, which must not become the first item of a new list.
  const taken = oldBits.length > 0 ? oldBits : [0]
  const { past = [], ownerId, createdOn } = old
  const next: Habit = { id, ...(ownerId ? { ownerId } : {}), ...(createdOn ? { createdOn } : {}), ...tidy({ ...old, bits: oldBits, ...change }, today, taken) }
  // A cleared note is sent as empty; leaving it out would keep the one on the server.
  if (old.note !== undefined && !next.note) next.note = ""
  const rules = rulesOf(old)
  const changed = JSON.stringify(rules) !== JSON.stringify(rulesOf(next))
  // A second edit on the same day replaces rules that no finished day has used.
  const kept = changed && past.at(-1)?.until !== today ? [...past, { until: today, ...rules }].slice(-MAX_PAST) : past
  if (kept.length > 0) next.past = kept

  const value = valueOn(s, today, id)
  const newValue = next.kind === "check" ? carryMarks(old, next, value) : value
  // The two ways of sharing keep their marks in different tables, so today's moves along.
  const moved = !!old.each !== !!next.each && s.logs[today]?.[id] !== undefined
  const relog = moved || newValue !== value
  const logs = relog ? { ...s.logs, [today]: { ...s.logs[today], [id]: newValue } } : s.logs
  const habits = s.habits.map((h) => (h.id === id ? next : h))
  commit({ ...s, habits, logs }, `habit:${id}`, ...(relog ? [`log:${today}:${id}`] : []))
}

// Today's marks of a checklist after an edit: only those of items that are still there.
function carryMarks(old: Habit, next: Habit, value: number): number {
  const [before, after] = [itemBits(old), itemBits(next)]
  if (after.length === 0) return isDone(old, value) ? 1 : 0
  return value & maskOf(after.filter((bit) => before.includes(bit)))
}

export function removeHabit(id: string) {
  const s = current
  const pending = Object.fromEntries(Object.entries(s.pending ?? {}).filter(([key]) => !key.endsWith(`:${id}`)))
  commit({ ...s, habits: s.habits.filter((h) => h.id !== id), logs: withoutHabit(s.logs, id), reflections: withoutHabit(s.reflections ?? {}, id), pending }, `gone:${id}`)
}

export function setValue(dateKey: string, habitId: string, value: number) {
  const s = current
  const day = { ...s.logs[dateKey], [habitId]: Math.max(0, value) }
  commit({ ...s, logs: { ...s.logs, [dateKey]: day } }, `log:${dateKey}:${habitId}`)
}

// Ends with the habit, so removing the habit also drops what waits for it.
export const cheerKey = (c: Cheer) => `cheer:${c.day}:${c.from}:${c.to}:${c.habitId}`

export function hasCheered(s: HabitStore, cheer: Cheer): boolean {
  return !!s.cheers?.some((c) => cheerKey(c) === cheerKey(cheer))
}

export function sendCheer(cheer: Cheer) {
  const s = current
  if (hasCheered(s, cheer)) return
  commit({ ...s, cheers: [...(s.cheers ?? []), cheer] }, cheerKey(cheer))
}

export function setReflection(dateKey: string, habitId: string, text: string) {
  const s = current
  const day = { ...s.reflections?.[dateKey], [habitId]: text.trim().slice(0, MAX_REFLECTION) }
  commit({ ...s, reflections: { ...s.reflections, [dateKey]: day } }, `reflection:${dateKey}:${habitId}`)
}

// Marks days another app reports as done, days off included.
export function fillDays(habitId: string, days: string[]) {
  const s = current
  const habit = s.habits.find((h) => h.id === habitId)
  if (!habit) return
  const open = days.filter((day) => !isDone(habit, valueOn(s, day, habitId)))
  if (open.length === 0) return
  const logs = { ...s.logs }
  for (const day of open) logs[day] = { ...logs[day], [habitId]: fullValue(habit) }
  commit({ ...s, logs }, ...open.map((day) => `log:${day}:${habitId}`))
}

// Makes one habit called `name` of this user's own Arabic and sirah habits, done on every day that
// either was. One shared with a group stays apart, because its members see it.
export function joinLearning(uid: string, name: string) {
  const s = current
  const old = s.habits.filter((h) => isOldLink(h.link) && (h.ownerId ?? uid) === uid)
  if (old.length === 0) return
  const [kept, ...rest] = old.filter((h) => !h.groupId)
  const gone = new Set(rest.map((h) => h.id))
  const logs = { ...s.logs }
  const moved: string[] = []
  for (const day of Object.keys(s.logs)) {
    if (!kept || valueOn(s, day, kept.id) > 0 || !rest.some((h) => valueOn(s, day, h.id) > 0)) continue
    logs[day] = { ...logs[day], [kept.id]: 1 }
    moved.push(`log:${day}:${kept.id}`)
  }
  const left = old.filter((h) => !gone.has(h.id))
  const habits = s.habits
    .filter((h) => !gone.has(h.id))
    .map((h): Habit =>
      left.includes(h) ? { ...h, link: "nafahat", name: OLD_LEARNING_NAMES.includes(h.name) ? name : h.name } : h
    )
  const pending = Object.fromEntries(Object.entries(s.pending ?? {}).filter(([key]) => !gone.has(key.split(":").at(-1)!)))
  commit(
    { ...s, habits, logs: rest.reduce((all, h) => withoutHabit(all, h.id), logs), pending },
    ...left.map((h) => `habit:${h.id}`),
    ...moved,
    ...rest.map((h) => `gone:${h.id}`)
  )
}

// A slip on a quit habit: the count starts again from today, or from `since` to take that back.
export function restartQuit(habitId: string, since = wibDateKey()) {
  updateHabit(habitId, { since })
}
