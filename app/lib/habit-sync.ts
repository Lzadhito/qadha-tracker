import { getSupabase, readStoredSession } from "~/lib/supabase"
import {
  onHabitsChanged,
  replaceHabits,
  useHabitStore,
  type Habit,
  type HabitGroup,
  type HabitStore,
} from "~/lib/habits"

// Keeps the habit tracker on this device and in Supabase the same. The phone stays the working copy:
// changes are saved locally at once and pushed a moment later. Pulling replaces the phone's copy with
// the server's when the server has anything; a phone with habits and an empty server uploads them
// instead, so habits made before signing in carry over.
//
// Shared habits: each phone pushes only the habits it owns. Logs on shared habits are last-writer-wins:
// the phone writes its own copy of each day it can see.

const PUSH_DELAY_MS = 800

let pulled = false
let pushTimer: ReturnType<typeof setTimeout> | undefined
let pushing: Promise<void> = Promise.resolve()

interface HabitRow {
  id: string
  user_id: string
  name: string
  kind: Habit["kind"]
  target: number | null
  since: string | null
  weekdays: number[]
  group_id: string | null
}

interface LogRow {
  habit_id: string
  day: string
  value: number
}

interface GroupRow {
  id: string
  name: string
  invite_code: string
  created_by: string
}

// Rebuilds the local store from server rows. Exported for tests.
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

async function userId(): Promise<string | undefined> {
  return readStoredSession()?.user.id
}

// Loads the server copy once per visit. Offline it just leaves the phone's copy in use.
export async function syncHabits(): Promise<void> {
  if (pulled) return
  const uid = await userId()
  if (!uid) return
  const supabase = await getSupabase()
  const [habits, logs, groups] = await Promise.all([
    supabase.from("habits").select("id, user_id, name, kind, target, since, weekdays, group_id"),
    supabase.from("habit_logs").select("habit_id, day, value"),
    supabase.from("habit_groups").select("id, name, invite_code, created_by"),
  ])
  if (habits.error || logs.error || groups.error) return

  const remoteHabits = (habits.data ?? []) as HabitRow[]
  const remoteGroups = (groups.data ?? []) as GroupRow[]
  const local = useHabitStore()()
  if (remoteHabits.length > 0 || remoteGroups.length > 0) {
    replaceHabits(fromRows(remoteHabits, (logs.data ?? []) as LogRow[], remoteGroups, uid))
  } else if (local.habits.length > 0) {
    await push(local)
  }
  pulled = true
  onHabitsChanged(schedulePush)
}

// After joining or creating a group, load the server copy again.
export async function refreshHabits(): Promise<void> {
  pulled = false
  await syncHabits()
}

export async function createGroup(name: string): Promise<void> {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from("habit_groups")
    .insert({ name: name.trim() })
    .select("id")
    .single()
  if (error) throw error
  const { error: memberError } = await supabase.from("habit_group_members").insert({ group_id: data.id })
  if (memberError) throw memberError
  await refreshHabits()
}

export async function joinGroup(code: string): Promise<void> {
  const supabase = await getSupabase()
  const { error } = await supabase.rpc("join_habit_group", { code: code.trim().toUpperCase() })
  if (error) throw error
  await refreshHabits()
}

function schedulePush() {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    pushing = pushing.then(() => push(useHabitStore()()))
  }, PUSH_DELAY_MS)
}

// Writes this phone's part: its own habits, and its copy of the day logs on every habit it can see.
async function push(s: HabitStore): Promise<void> {
  const uid = await userId()
  if (!uid) return
  const supabase = await getSupabase()

  const mine = s.habits.filter((h) => (h.ownerId ?? uid) === uid)
  const mineIds = mine.map((h) => h.id)
  const sharedOthers = s.habits.filter((h) => (h.ownerId ?? uid) !== uid).map((h) => h.id)

  if (mine.length > 0) {
    const { error } = await supabase.from("habits").upsert(
      mine.map((h) => ({
        id: h.id,
        user_id: uid,
        name: h.name,
        kind: h.kind,
        target: h.target ?? null,
        since: h.since ?? null,
        weekdays: h.kind === "tasks" ? (h.weekdays ?? []) : [],
        group_id: h.groupId ?? null,
      }))
    )
    if (error) throw error
  }

  // Habits this phone made and no longer has are removed from the server.
  const drop = supabase.from("habits").delete().eq("user_id", uid)
  const { error: dropErr } = await (mineIds.length > 0 ? drop.not("id", "in", `(${mineIds.join(",")})`) : drop)
  if (dropErr) throw dropErr

  // Logs: replace this phone's view of its own habits and of the shared ones it did not make.
  const ownLogTargets = [...mineIds]
  if (ownLogTargets.length > 0) {
    const { error } = await supabase.from("habit_logs").delete().in("habit_id", ownLogTargets)
    if (error) throw error
  }
  if (sharedOthers.length > 0) {
    const { error } = await supabase.from("habit_logs").delete().eq("user_id", uid).in("habit_id", sharedOthers)
    if (error) throw error
  }

  const logRows = Object.entries(s.logs).flatMap(([day, values]) =>
    Object.entries(values)
      .filter(([, value]) => value > 0)
      .map(([habit_id, value]) => ({ habit_id, user_id: uid, day, value }))
  )
  if (logRows.length > 0) {
    const { error } = await supabase.from("habit_logs").upsert(logRows, { onConflict: "habit_id,day" })
    if (error) throw error
  }
}


