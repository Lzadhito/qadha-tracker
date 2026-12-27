import { getSupabase, readStoredSession } from "~/lib/supabase"
import { onHabitsChanged, replaceHabits, useHabitStore, type Habit, type HabitStore } from "~/lib/habits"

// Keeps the habit tracker on this device and in Supabase the same. The phone stays the working copy:
// changes are saved locally at once and pushed a moment later. Pulling replaces the phone's copy
// with the server's only when the server has habits; a phone with habits and an empty server
// uploads its habits instead, so habits made before signing in carry over.

const PUSH_DELAY_MS = 800

let pulled = false
let pushTimer: ReturnType<typeof setTimeout> | undefined
let pushing: Promise<void> = Promise.resolve()

interface HabitRow {
  id: string
  name: string
  kind: Habit["kind"]
  target: number | null
  since: string | null
  weekdays: number[]
}

interface LogRow {
  habit_id: string
  day: string
  value: number
}

export function fromRows(habits: HabitRow[], logs: LogRow[]): HabitStore {
  const out: HabitStore = { habits: [], logs: {} }
  for (const h of habits) {
    out.habits.push({
      id: h.id,
      name: h.name,
      kind: h.kind,
      ...(h.target != null ? { target: h.target } : {}),
      ...(h.since != null ? { since: h.since } : {}),
      ...(h.kind === "tasks" ? { weekdays: h.weekdays } : {}),
    })
  }
  for (const l of logs) {
    out.logs[l.day] = { ...out.logs[l.day], [l.habit_id]: l.value }
  }
  return out
}

async function userId(): Promise<string | undefined> {
  return readStoredSession()?.user.id
}

// Loads the server copy once per visit. Safe to call often; offline it just leaves the phone's copy.
export async function syncHabits(): Promise<void> {
  if (pulled) return
  const uid = await userId()
  if (!uid) return
  const supabase = await getSupabase()
  const [{ data: habits, error: hErr }, { data: logs, error: lErr }] = await Promise.all([
    supabase.from("habits").select("id, name, kind, target, since, weekdays"),
    supabase.from("habit_logs").select("habit_id, day, value"),
  ])
  if (hErr || lErr) return

  const local = useHabitStore()()
  if ((habits ?? []).length > 0) {
    replaceHabits(fromRows((habits ?? []) as HabitRow[], (logs ?? []) as LogRow[]))
  } else if (local.habits.length > 0) {
    await push(local)
  }
  pulled = true
  onHabitsChanged(schedulePush)
}

function schedulePush() {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    pushing = pushing.then(() => push(useHabitStore()()))
  }, PUSH_DELAY_MS)
}

// Writes the whole copy: upserts what is here, removes habits the phone no longer has, and replaces
// the day logs. The data is small, so replacing is simpler than diffing.
async function push(s: HabitStore): Promise<void> {
  const uid = await userId()
  if (!uid) return
  const supabase = await getSupabase()

  const habitRows = s.habits.map((h) => ({
    id: h.id,
    user_id: uid,
    name: h.name,
    kind: h.kind,
    target: h.target ?? null,
    since: h.since ?? null,
    weekdays: h.kind === "tasks" ? (h.weekdays ?? []) : [],
  }))
  if (habitRows.length > 0) {
    const { error } = await supabase.from("habits").upsert(habitRows)
    if (error) throw error
  }

  const keep = s.habits.map((h) => h.id)
  const remove = supabase.from("habits").delete()
  const { error: dropErr } = await (keep.length > 0 ? remove.not("id", "in", `(${keep.join(",")})`) : remove.neq("id", crypto.randomUUID()))
  if (dropErr) throw dropErr

  const { error: clearErr } = await supabase.from("habit_logs").delete().neq("habit_id", crypto.randomUUID())
  if (clearErr) throw clearErr
  const logRows = Object.entries(s.logs).flatMap(([day, values]) =>
    Object.entries(values)
      .filter(([, value]) => value > 0)
      .map(([habit_id, value]) => ({ habit_id, user_id: uid, day, value }))
  )
  if (logRows.length > 0) {
    const { error } = await supabase.from("habit_logs").insert(logRows)
    if (error) throw error
  }
}
