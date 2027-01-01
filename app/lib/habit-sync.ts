import type { SupabaseClient } from "@supabase/supabase-js"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { t } from "~/lib/i18n"
import {
  addDays,
  applyServerHabits,
  cheerKey,
  claimHabits,
  currentHabits,
  habitOn,
  onHabitsChanged,
  reflectionOn,
  settlePending,
  valueOn,
  type Cheer,
  type Habit,
  type HabitLogs,
  type HabitReflections,
  type HabitStore,
} from "~/lib/habits"
import { pullLinkedDays } from "~/lib/habit-links"
import { wibDateKey } from "~/lib/wib"

// Keeps the habit tracker on this device and in Supabase the same. Every change is saved here first
// and marked as pending. A sync sends only the pending changes, then loads the server's copy with
// whatever is still pending on top, so nothing made offline is overwritten.

const REQUEST_TIMEOUT_MS = 20_000
const PUSH_DELAY_MS = 500
const PAGE = 1000 // Supabase returns at most this many rows per request

let timer: ReturnType<typeof setTimeout> | undefined
let running: Promise<void> | undefined
let again = false

interface HabitRow {
  id: string
  name: string
  kind: Habit["kind"]
  target: number | null
  since: string | null
  weekdays: number[]
  created_at?: string
  user_id: string
  group_id: string | null
  details: Pick<Habit, "unit" | "items" | "bits" | "link" | "paidOff" | "reflect" | "chores" | "who" | "each" | "note" | "noteSeen" | "past">
}

interface GroupRow {
  id: string
  name: string
  invite_code: string
  created_by: string
}

interface MemberRow {
  group_id: string
  user_id: string
  name: string | null
}

interface LogRow {
  habit_id: string
  day: string
  value: number
}

interface MemberLogRow extends LogRow {
  user_id: string
}

interface ReflectionRow {
  habit_id: string
  day: string
  body: string
}

interface NoteRow {
  habit_id: string
  body: string
  seen: boolean
}

interface Rows {
  notes?: NoteRow[]
  habits: HabitRow[]
  logs: LogRow[]
  memberLogs?: MemberLogRow[]
  reflections?: ReflectionRow[]
  groups?: GroupRow[]
  members?: MemberRow[]
}

function toLogs(rows: LogRow[]): HabitLogs {
  const logs: HabitLogs = {}
  for (const l of rows) (logs[l.day] ??= {})[l.habit_id] = l.value
  return logs
}

// Whether a habit was done by each member themselves on a day, and so has a value per member. An
// edit can switch this, and the days before it stay where they were written.
function eachOn(habits: Habit[]) {
  const byId = new Map(habits.map((h) => [h.id, h]))
  return (id: string, day: string) => {
    const habit = byId.get(id)
    return !!habit && !!habitOn(habit, day).each
  }
}

export function fromRows({ habits, logs, notes = [], memberLogs = [], reflections = [], groups = [], members = [] }: Rows, uid = ""): HabitStore {
  const out: HabitStore = { habits: [], logs: {}, reflections: {}, groups: [], others: {} }
  for (const h of habits) {
    // Only for the member who wrote it. The database keeps it apart (migration 15); until that has
    // run it still comes with the habit.
    const { note: inDetails, noteSeen: seenInDetails, ...details } = h.details
    const row = notes.find((n) => n.habit_id === h.id)
    const note = row ? row.body : inDetails
    const noteSeen = row ? row.seen : seenInDetails
    out.habits.push({
      id: h.id,
      name: h.name,
      kind: h.kind,
      ownerId: h.user_id,
      ...(h.created_at ? { createdOn: wibDateKey(new Date(h.created_at)) } : {}),
      ...(h.group_id ? { groupId: h.group_id } : {}),
      ...(h.target != null ? { target: h.target } : {}),
      ...(h.since != null ? { since: h.since } : {}),
      ...(h.kind === "tasks" || h.weekdays.length > 0 ? { weekdays: h.weekdays } : {}),
      ...details,
      ...(note && h.user_id === uid ? { note, ...(noteSeen ? { noteSeen } : {}) } : {}),
    })
  }
  const isEach = eachOn(out.habits)
  out.logs = toLogs([
    ...logs.filter((l) => !isEach(l.habit_id, l.day)),
    ...memberLogs.filter((l) => l.user_id === uid && isEach(l.habit_id, l.day)),
  ])
  for (const r of reflections) (out.reflections![r.day] ??= {})[r.habit_id] = r.body
  for (const id of new Set(memberLogs.map((l) => l.user_id))) {
    if (id !== uid) out.others![id] = toLogs(memberLogs.filter((l) => l.user_id === id))
  }
  out.groups = groups.map((g) => ({
    id: g.id,
    name: g.name,
    inviteCode: g.invite_code,
    createdByMe: g.created_by === uid,
    members: members
      .filter((m) => m.group_id === g.id)
      .map((m) => ({ id: m.user_id, ...(m.name ? { name: m.name } : {}) })),
  }))
  return out
}

// Safe to call often: calls during a sync cause one more afterwards. Failures keep the pending
// changes for the next call.
export function syncHabits(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await syncOnce()
    } while (again)
  })().finally(() => {
    running = undefined
  })
  return running
}

// Syncs now, after changes, and when the app comes back online or into view.
export function startHabitSync(): () => void {
  const uid = readStoredSession()?.user.id
  if (uid) claimHabits(uid)
  const run = () => {
    // After the sync, so a day unticked on another phone is known and stays that way.
    syncHabits()
      .then(() => pullLinkedDays(syncHabits))
      .catch(() => {
        // offline or Supabase paused: the changes stay pending
      })
  }
  const push = () => {
    syncHabits().catch(() => {})
  }
  const onVisible = () => {
    if (document.visibilityState === "visible") run()
  }
  onHabitsChanged(() => {
    clearTimeout(timer)
    timer = setTimeout(push, PUSH_DELAY_MS)
  })
  window.addEventListener("online", run)
  document.addEventListener("visibilitychange", onVisible)
  run()
  return () => {
    window.removeEventListener("online", run)
    document.removeEventListener("visibilitychange", onVisible)
  }
}

async function syncOnce(): Promise<void> {
  const supabase = await getSupabase()
  // Without a live session requests run as anon: reads come back empty and writes are refused,
  // which would look like an emptied server.
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) return
  claimHabits(uid)
  await sendPending(supabase, uid)
  const [server, reflections, cheers] = await Promise.all([load(supabase, uid), syncReflections(supabase, uid), syncCheers(supabase)])
  // Signed out or switched account while loading
  if (readStoredSession()?.user.id === uid) {
    applyServerHabits({ ...server, reflections: reflections ?? currentHabits().reflections, ...(cheers ? { cheers } : {}) })
  }
}

const timeout = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS)

// Every row of a query, page by page.
async function allRows<Row>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>
): Promise<Row[]> {
  const rows: Row[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    rows.push(...(data as Row[]))
    if ((data as Row[]).length < PAGE) return rows
  }
}

// The others' days that the screens count: this month's, and this week's even where it began last month.
export function friendsFrom(today: string): string {
  const [month, week] = [`${today.slice(0, 7)}-01`, addDays(today, -6)]
  return month < week ? month : week
}

async function load(supabase: SupabaseClient, uid: string): Promise<HabitStore> {
  const memberLogs = () => supabase.from("habit_member_logs").select("habit_id, user_id, day, value")
  const [habits, logs, mine, others, groups, members, notes] = await Promise.all([
    allRows<HabitRow>((from, to) =>
      supabase
        .from("habits")
        .select("id, user_id, name, kind, target, since, weekdays, created_at, group_id, details")
        .order("created_at")
        .order("id")
        .range(from, to)
        .abortSignal(timeout())
    ),
    allRows<LogRow>((from, to) =>
      supabase
        .from("habit_logs")
        .select("habit_id, day, value")
        .order("day")
        .order("habit_id")
        .range(from, to)
        .abortSignal(timeout())
    ),
    allRows<MemberLogRow>((from, to) =>
      memberLogs().eq("user_id", uid).order("day").order("habit_id").range(from, to).abortSignal(timeout())
    ),
    allRows<MemberLogRow>((from, to) =>
      memberLogs()
        .neq("user_id", uid)
        .gte("day", friendsFrom(wibDateKey()))
        .order("day")
        .order("user_id")
        .order("habit_id")
        .range(from, to)
        .abortSignal(timeout())
    ),
    allRows<GroupRow>((from, to) =>
      supabase
        .from("habit_groups")
        .select("id, name, invite_code, created_by")
        .order("created_at")
        .range(from, to)
        .abortSignal(timeout())
    ),
    allRows<MemberRow>((from, to) =>
      supabase
        .from("habit_group_members")
        .select("group_id, user_id, name")
        .order("joined_at")
        .range(from, to)
        .abortSignal(timeout())
    ),
    allRows<NoteRow>((from, to) =>
      supabase.from("habit_notes").select("habit_id, body, seen").order("habit_id").range(from, to).abortSignal(timeout())
    ).catch((error) => {
      if (isMissing(error)) return []
      throw error
    }),
  ])
  return fromRows({ habits, logs, memberLogs: [...mine, ...others], groups, members, notes }, uid)
}

// The table is not there yet: its migration has not run.
function isMissing(error: { code?: string }): boolean {
  return error.code === "PGRST205" || error.code === "42P01"
}

// Apart from the rest, so habits keep syncing where the table does not exist yet (migration 13). What
// was written then stays pending, and undefined means: keep this phone's copy.
async function syncReflections(supabase: SupabaseClient, uid: string): Promise<HabitReflections | undefined> {
  try {
    const s = currentHabits()
    const pending = Object.entries(s.pending ?? {}).filter(([key]) => key.startsWith("reflection:"))
    await sendRows(
      pending,
      (key) => {
        const [, day, habit_id] = key.split(":")
        return { habit_id, user_id: uid, day, body: reflectionOn(s, day, habit_id) }
      },
      (rows) => supabase.from("habit_reflections").upsert(rows, { onConflict: "habit_id,user_id,day" }).abortSignal(timeout())
    )
    const rows = await allRows<ReflectionRow>((from, to) =>
      supabase
        .from("habit_reflections")
        .select("habit_id, day, body")
        .order("day")
        .order("habit_id")
        .range(from, to)
        .abortSignal(timeout())
    )
    return fromRows({ habits: [], logs: [], reflections: rows }).reflections
  } catch {
    return undefined
  }
}

// Apart from the rest too (migration 17). Undefined: there is nowhere to keep cheers, so the app
// offers none.
async function syncCheers(supabase: SupabaseClient): Promise<Cheer[] | undefined> {
  try {
    const s = currentHabits()
    const pending = Object.entries(s.pending ?? {}).filter(([key]) => key.startsWith("cheer:"))
    await sendRows(
      pending,
      (key) => {
        const c = s.cheers?.find((cheer) => cheerKey(cheer) === key)
        return c && { habit_id: c.habitId, day: c.day, from_user: c.from, to_user: c.to }
      },
      (rows) =>
        supabase.from("habit_cheers").upsert(rows, { onConflict: "habit_id,day,from_user,to_user", ignoreDuplicates: true }).abortSignal(timeout())
    )
    const rows = await allRows<{ habit_id: string; day: string; from_user: string; to_user: string }>((from, to) =>
      supabase
        .from("habit_cheers")
        .select("habit_id, day, from_user, to_user")
        .gte("day", addDays(wibDateKey(), -1))
        .order("day")
        .order("habit_id")
        .order("from_user")
        .order("to_user")
        .range(from, to)
        .abortSignal(timeout())
    )
    return rows.map((r) => ({ habitId: r.habit_id, day: r.day, from: r.from_user, to: r.to_user }))
  } catch {
    return undefined
  }
}

// `myName` is how the other members see this user.
export async function createGroup(name: string, myName: string): Promise<string> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.from("habit_groups").insert({ name: name.trim() }).select("id").single()
  if (error) throw error
  const { error: memberError } = await supabase.from("habit_group_members").insert({ group_id: data.id, name: myName.trim() })
  if (memberError) {
    // Without a member the group cannot hold habits, so do not leave it behind.
    await supabase.from("habit_groups").delete().eq("id", data.id)
    throw memberError
  }
  await syncHabits()
  return data.id as string
}

export async function joinGroup(code: string, myName: string): Promise<string> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc("join_habit_group", { code: code.trim().toUpperCase() })
  if (error) throw error
  // Without a name the group page asks for one.
  if (myName.trim()) await saveMemberName(myName)
  else await syncHabits()
  return data as string
}

export async function saveMemberName(name: string): Promise<void> {
  const supabase = await getSupabase()
  const { error } = await supabase.rpc("set_habit_member_name", { new_name: name.trim() })
  if (error) throw error
  await syncHabits()
}

// Sends what is waiting first, so today's ticks are part of what the others keep.
async function changeGroup(fn: string, args: Record<string, string>): Promise<void> {
  await syncHabits()
  const supabase = await getSupabase()
  const { error } = await supabase.rpc(fn, args)
  if (error) throw error
  await syncHabits()
}

export const leaveGroup = (groupId: string) => changeGroup("leave_habit_group", { gid: groupId })
export const removeMember = (groupId: string, userId: string) => changeGroup("remove_habit_group_member", { gid: groupId, member: userId })
export const newInviteCode = (groupId: string) => changeGroup("new_invite_code", { gid: groupId })

// The name this user shows in one group.
export const saveGroupName = (groupId: string, name: string) => changeGroup("set_habit_group_name", { gid: groupId, new_name: name.trim() })

async function sendPending(supabase: SupabaseClient, uid: string): Promise<void> {
  const s = currentHabits()
  const pending = Object.entries(s.pending ?? {})
  const of = (kind: string) => pending.filter(([key]) => key.startsWith(`${kind}:`))

  // Habits go before their logs, which refer to them.
  await sendRows(of("habit"), (key) => {
    const h = s.habits.find((habit) => `habit:${habit.id}` === key)
    return h && habitRow(h, uid)
  }, (rows) => supabase.from("habits").upsert(rows).abortSignal(timeout()))

  const each = eachOn(s.habits)
  const logRow = (key: string) => {
    const [, day, habit_id] = key.split(":")
    return { habit_id, user_id: uid, day, value: valueOn(s, day, habit_id) }
  }
  const isEach = ([key]: [string, string]) => {
    const [, day, id] = key.split(":")
    return each(id, day)
  }
  await sendRows(of("log").filter((entry) => !isEach(entry)), logRow, (rows) =>
    supabase.from("habit_logs").upsert(rows, { onConflict: "habit_id,day" }).abortSignal(timeout())
  )
  await sendRows(of("log").filter(isEach), logRow, (rows) =>
    supabase.from("habit_member_logs").upsert(rows, { onConflict: "habit_id,user_id,day" }).abortSignal(timeout())
  )

  const gone = of("gone")
  if (gone.length > 0) {
    const ids = gone.map(([key]) => key.slice("gone:".length))
    const { error } = await supabase.from("habits").delete().in("id", ids).abortSignal(timeout())
    if (error) throw error
    settlePending(Object.fromEntries(gone))
  }
}

function habitRow(h: Habit, uid: string) {
  return {
    id: h.id,
    user_id: uid,
    name: h.name,
    kind: h.kind,
    target: h.target ?? null,
    since: h.since ?? null,
    weekdays: h.weekdays ?? [],
    group_id: h.groupId ?? null,
    details: { unit: h.unit, items: h.items, bits: h.bits, link: h.link, paidOff: h.paidOff, reflect: h.reflect, chores: h.chores, who: h.who, each: h.each, note: h.note, noteSeen: h.noteSeen, past: h.past },
  }
}

// Postgres class 22 (data) / 23 (constraint, such as a habit deleted on another phone) and 42501
// (not allowed): sending again can never succeed. "permission denied for table" is also 42501, but
// means the database is not set up yet, so those changes wait.
function isRejected(error: { code?: string; message?: string }): boolean {
  if (error.message?.startsWith("permission denied")) return false
  return /^2[23]|^42501$/.test(error.code ?? "")
}

async function sendRows<Row>(
  entries: [string, string][],
  toRow: (key: string) => Row | undefined,
  send: (rows: Row[]) => PromiseLike<{ error: { code?: string; message?: string } | null }>
): Promise<void> {
  if (entries.length === 0) return
  const rows = entries.flatMap(([key]) => toRow(key) ?? [])
  const { error } = rows.length > 0 ? await send(rows) : { error: null }
  if (!error) return settlePending(Object.fromEntries(entries))
  if (!isRejected(error)) throw error
  if (entries.length > 1) {
    // One bad row refuses the whole request, so find it by sending them one by one.
    for (const entry of entries) await sendRows([entry], toRow, send)
    return
  }
  settlePending(Object.fromEntries(entries))
  const { toast } = await import("solid-sonner")
  toast.error(t("common.syncRejected"))
}
