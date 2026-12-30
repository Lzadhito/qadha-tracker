import { addDays, currentHabits, linkOf, setValue, updateHabit, valueOn, type Habit } from "~/lib/habits"
import { mergePendingQadha, qadhaDay, type QadhaEntry } from "~/lib/month-qadha"
import { getOps } from "~/lib/outbox"
import { isPaidOff, todayQadha, type Prayer } from "~/lib/queries/use-remaining"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { wibDateKey, wibDayRange } from "~/lib/wib"

// The qadha habit has no mark of its own to tap. A day is done once any qadha, prayer or fast, was
// logged for it, so the ledger stays the only truth. Logging here ticks it at once, also offline;
// the pull corrects it for what happened on another device or was deleted.

const DAYS_BACK = 30
const PAGE = 1000 // Supabase returns at most this many rows per request

export function qadhaHabit(uid = readStoredSession()?.user.id): Habit | undefined {
  return currentHabits().habits.find((h) => linkOf(h) === "qadha" && (h.ownerId ?? uid) === uid)
}

// Days before the habit was made are not its own.
const startOf = (habit: Habit) => habit.createdOn ?? wibDateKey()

function mark(habit: Habit, day: string, done: boolean) {
  if (valueOn(currentHabits(), day, habit.id) > 0 !== done) setValue(day, habit.id, done ? 1 : 0)
}

export function tickQadhaDays(days: string[]) {
  const habit = qadhaHabit()
  if (!habit) return
  for (const day of new Set(days)) if (day >= startOf(habit) && day <= wibDateKey()) mark(habit, day, true)
}

// After an undo: today is open again once no prayer is left on it. A fast logged today brings the
// mark back with the next pull.
export function untickQadhaToday() {
  const habit = qadhaHabit()
  if (habit && todayQadha().length === 0) mark(habit, wibDateKey(), false)
}

export async function pullQadhaDays(uid: string) {
  const habit = qadhaHabit(uid)
  if (!habit) return
  const today = wibDateKey()
  const back = addDays(today, -DAYS_BACK)
  const from = startOf(habit) > back ? startOf(habit) : back
  const { start } = wibDayRange(from)
  const before = getOps()
  const supabase = await getSupabase()
  const [prayers, fasts] = await Promise.all([
    supabase
      .from("prayer_ledger")
      .select("id, prayer, logged_at")
      .eq("user_id", uid)
      .eq("entry_type", "qadha")
      .gte("logged_at", start)
      .order("logged_at", { ascending: false }),
    supabase
      .from("fasting_ledger")
      .select("id, logged_at, fasted_on")
      .eq("user_id", uid)
      .eq("entry_type", "qadha")
      .gte("logged_at", start)
      .order("logged_at", { ascending: false }),
  ])
  if (prayers.error) throw prayers.error
  if (fasts.error) throw fasts.error
  if (readStoredSession()?.user.id !== uid || !qadhaHabit(uid)) return

  const base = { entry_type: "qadha" as const, amount: -1 }
  const entries: QadhaEntry[] = [
    ...prayers.data.map((r) => ({ ...base, id: r.id as string, obligation: "prayer" as const, prayer: r.prayer as Prayer, logged_at: r.logged_at as string, day: qadhaDay(r.logged_at as string) })),
    ...fasts.data.map((r) => ({ ...base, id: r.id as string, obligation: "fasting" as const, logged_at: r.logged_at as string, day: qadhaDay(r.logged_at as string, r.fasted_on as string | null) })),
  ]
  const mine = getOps().filter((op) => op.uid === uid)
  const done = new Set(mergePendingQadha(entries, mine, "").map((entry) => entry.day))
  // Something logged or sent while asking, or more rows than one answer holds, may be missing here.
  const complete = getOps() === before && prayers.data.length < PAGE && fasts.data.length < PAGE
  for (let day = from; day <= today; day = addDays(day, 1)) {
    if (done.has(day) || complete) mark(habit, day, done.has(day))
  }
}

// Once nothing is owed the habit stops being due, until something is owed again. Call only when qadha
// is set up: an empty ledger owes nothing either.
export async function pullPaidOff(uid: string) {
  if (!qadhaHabit(uid)) return
  const paid = await isPaidOff(uid)
  const habit = qadhaHabit(uid)
  if (readStoredSession()?.user.id !== uid || !habit || paid === !!habit.paidOff) return
  updateHabit(habit.id, { paidOff: paid ? wibDateKey() : undefined })
}
