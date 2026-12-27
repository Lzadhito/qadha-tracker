import type { SupabaseClient } from "@supabase/supabase-js"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { t } from "~/lib/i18n"
import {
  applyServerHabits,
  claimHabits,
  currentHabits,
  onHabitsChanged,
  settlePending,
  valueOn,
  type Habit,
  type HabitStore,
} from "~/lib/habits"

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
  user_id: string
  group_id: string | null
}

interface GroupRow {
  id: string
  name: string
  invite_code: string
  created_by: string
}

interface LogRow {
  habit_id: string
  day: string
  value: number
}

export function fromRows(habits: HabitRow[], logs: LogRow[], groups: GroupRow[] = [], uid = ""): HabitStore {
  const out: HabitStore = { habits: [], logs: {}, groups: [] }
  for (const h of habits) {
    out.habits.push({
      id: h.id,
      name: h.name,
      kind: h.kind,
      ownerId: h.user_id,
      ...(h.group_id ? { groupId: h.group_id } : {}),
      ...(h.target != null ? { target: h.target } : {}),
      ...(h.since != null ? { since: h.since } : {}),
      ...(h.kind === "tasks" ? { weekdays: h.weekdays } : {}),
    })
  }
  for (const l of logs) {
    out.logs[l.day] = { ...out.logs[l.day], [l.habit_id]: l.value }
  }
  out.groups = groups.map((g) => ({
    id: g.id,
    name: g.name,
    inviteCode: g.invite_code,
    createdByMe: g.created_by === uid,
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
    syncHabits().catch(() => {
      // offline or Supabase paused: the changes stay pending
    })
  }
  const onVisible = () => {
    if (document.visibilityState === "visible") run()
  }
  onHabitsChanged(() => {
    clearTimeout(timer)
    timer = setTimeout(run, PUSH_DELAY_MS)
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
  const server = await load(supabase, uid)
  // Signed out or switched account while loading
  if (readStoredSession()?.user.id === uid) applyServerHabits(server)
}

const timeout = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS)

async function load(supabase: SupabaseClient, uid: string): Promise<HabitStore> {
  const { data: habits, error } = await supabase
    .from("habits")
    .select("id, user_id, name, kind, target, since, weekdays, group_id")
    .order("created_at")
    .abortSignal(timeout())
  if (error) throw error
  const logs: LogRow[] = []
  for (;;) {
    const { data, error: logError } = await supabase
      .from("habit_logs")
      .select("habit_id, day, value")
      .order("day")
      .order("habit_id")
      .range(logs.length, logs.length + PAGE - 1)
      .abortSignal(timeout())
    if (logError) throw logError
    logs.push(...(data as LogRow[]))
    if (data.length < PAGE) break
  }
  const { data: groups, error: groupError } = await supabase
    .from("habit_groups")
    .select("id, name, invite_code, created_by")
    .order("created_at")
    .abortSignal(timeout())
  if (groupError) throw groupError
  return fromRows(habits as HabitRow[], logs, groups as GroupRow[], uid)
}

export async function createGroup(name: string): Promise<void> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.from("habit_groups").insert({ name: name.trim() }).select("id").single()
  if (error) throw error
  const { error: memberError } = await supabase.from("habit_group_members").insert({ group_id: data.id })
  if (memberError) {
    // Without a member the group cannot hold habits, so do not leave it behind.
    await supabase.from("habit_groups").delete().eq("id", data.id)
    throw memberError
  }
  await syncHabits()
}

export async function joinGroup(code: string): Promise<void> {
  const supabase = await getSupabase()
  const { error } = await supabase.rpc("join_habit_group", { code: code.trim().toUpperCase() })
  if (error) throw error
  await syncHabits()
}

async function sendPending(supabase: SupabaseClient, uid: string): Promise<void> {
  const s = currentHabits()
  const pending = Object.entries(s.pending ?? {})
  const of = (kind: string) => pending.filter(([key]) => key.startsWith(`${kind}:`))

  // Habits go before their logs, which refer to them.
  await sendRows(of("habit"), (key) => {
    const h = s.habits.find((habit) => `habit:${habit.id}` === key)
    return h && habitRow(h, uid)
  }, (rows) => supabase.from("habits").upsert(rows).abortSignal(timeout()))

  await sendRows(of("log"), (key) => {
    const [, day, habit_id] = key.split(":")
    return { habit_id, user_id: uid, day, value: valueOn(s, day, habit_id) }
  }, (rows) => supabase.from("habit_logs").upsert(rows, { onConflict: "habit_id,day" }).abortSignal(timeout()))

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
  }
}

// Postgres class 22 (data) / 23 (constraint, such as a habit deleted on another phone) and 42501
// (not allowed): sending again can never succeed.
function isRejected(error: { code?: string }): boolean {
  return /^2[23]|^42501$/.test(error.code ?? "")
}

async function sendRows<Row>(
  entries: [string, string][],
  toRow: (key: string) => Row | undefined,
  send: (rows: Row[]) => PromiseLike<{ error: { code?: string } | null }>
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
