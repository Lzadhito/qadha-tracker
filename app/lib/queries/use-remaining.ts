import { createMemo, createSignal, type Accessor } from "solid-js"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { queryClient } from "~/lib/query-client"
import {
  applyToDayLog,
  fastingDelta,
  getOps,
  prayerDeltas,
  removeOp,
  subscribe,
  type DayEntry,
  type Op,
} from "~/lib/outbox"
import { wibDateKey, wibDayRange } from "~/lib/wib"
import { createQuery } from "./create-query"

export const PRAYERS = ["subuh", "zuhur", "asar", "maghrib", "isya"] as const
export type Prayer = (typeof PRAYERS)[number]

// Server data here only ever reflects synced rows; the hooks below overlay the outbox's pending
// ops on top, so a log shows up instantly and survives a reload even while Supabase is down.

// ponytail: last-known server data for the log screen, seeded as initialData (updatedAt 0 = stale,
// so it refetches on mount). Per-user clearing lives in signOut().
const cacheKey = (key: string) => `qadha:cache:${key}`

function cachedData<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(cacheKey(key))
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}

function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(cacheKey(key), JSON.stringify(value))
  } catch {
    // quota or private mode: cache is best-effort
  }
}

export function clearCachedRemaining() {
  localStorage.removeItem(cacheKey("prayer-remaining"))
  localStorage.removeItem(cacheKey("fasting-remaining"))
  localStorage.removeItem(cacheKey("prayer-today"))
}

// How many qadha of each prayer a day's log holds (for the card's "Today ×N").
export function countByPrayer(entries: readonly DayEntry[]): Record<Prayer, number> {
  const counts = { subuh: 0, zuhur: 0, asar: 0, maghrib: 0, isya: 0 }
  for (const e of entries) counts[e.prayer]++
  return counts
}

// Grid cells already taken, as "prayer:anchor". Unanchored entries fill no cell.
export function loggedCells(entries: readonly DayEntry[]): Set<string> {
  return new Set(entries.filter((e) => e.anchor).map((e) => `${e.prayer}:${e.anchor}`))
}

export function wibDateStr(): string {
  return wibDateKey()
}

export interface PrayerRemaining {
  prayer: Prayer
  remaining: number
  displayRemaining: number
}

interface FastingRemaining {
  remaining: number
  displayRemaining: number
}

async function requireSession() {
  const supabase = await getSupabase()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error("Not authenticated")
  return { supabase, session }
}

const [ops, setOps] = createSignal(getOps())
subscribe(() => setOps(getOps()))

export function usePendingOps(): Accessor<Op[]> {
  return createMemo(() => {
    const uid = readStoredSession()?.user.id
    return ops().filter((op) => op.uid === uid)
  })
}

// ─── Merging (pure, shared with the sync ack below) ──────────────────────────

function withPrayerOps(rows: PrayerRemaining[], ops: Op[]): PrayerRemaining[] {
  if (!ops.length) return rows
  const totals: Partial<Record<Prayer, number>> = {}
  for (const op of ops) {
    for (const [prayer, delta] of Object.entries(prayerDeltas(op)) as [Prayer, number][]) {
      totals[prayer] = (totals[prayer] ?? 0) + delta
    }
  }
  return rows.map((r) => {
    const remaining = r.remaining + (totals[r.prayer] ?? 0)
    return { prayer: r.prayer, remaining, displayRemaining: Math.max(0, remaining) }
  })
}

function withFastingOps(data: FastingRemaining, ops: Op[]): FastingRemaining {
  const remaining = ops.reduce((sum, op) => sum + fastingDelta(op), data.remaining)
  return { remaining, displayRemaining: Math.max(0, remaining) }
}

function withDayOps(done: DayEntry[], ops: Op[], dateKey: string): DayEntry[] {
  if (!ops.length) return done
  const next = [...done]
  for (const op of ops) applyToDayLog(next, op, dateKey)
  return next
}

// Called by the sync once an op is confirmed by the server: fold it into the cached server data
// and drop it from the outbox in the same tick, so the displayed numbers never flicker.
export async function commitSyncedOp(op: Op, applied: boolean) {
  const todayKey = wibDateKey()
  // A fetch that started before this write landed would overwrite the patch with stale data.
  await Promise.all(
    ["prayer-remaining", "fasting-remaining", "prayer-today"].map((key) =>
      queryClient.cancelQueries({ queryKey: [key] })
    )
  )
  if (applied) {
    const prayers = queryClient.getQueryData<PrayerRemaining[]>(["prayer-remaining"])
    if (prayers) {
      const next = withPrayerOps(prayers, [op])
      queryClient.setQueryData(["prayer-remaining"], next)
      writeCache("prayer-remaining", next)
    }
    const fasting = queryClient.getQueryData<FastingRemaining>(["fasting-remaining"])
    if (fasting) {
      const next = withFastingOps(fasting, [op])
      queryClient.setQueryData(["fasting-remaining"], next)
      writeCache("fasting-remaining", next)
    }
    const today = queryClient.getQueryData<DayEntry[]>(["prayer-today", todayKey])
    if (today) {
      const next = withDayOps(today, [op], todayKey)
      queryClient.setQueryData(["prayer-today", todayKey], next)
      writeCache("prayer-today", { dateKey: todayKey, entries: next })
    }
  }
  removeOp(op.id)
}

// ─── Server totals ───────────────────────────────────────────────────────────

const PAGE = 1000 // Supabase returns at most this many rows per request

// Every amount in a ledger: a long qadha history has more rows than one request holds.
async function ledger<Row>(table: "prayer_ledger" | "fasting_ledger", columns: string, uid: string): Promise<Row[]> {
  const supabase = await getSupabase()
  const rows: Row[] = []
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .eq("user_id", uid)
      .order("id")
      .range(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    rows.push(...((data ?? []) as Row[]))
    if ((data?.length ?? 0) < PAGE) return rows
  }
}

async function fetchPrayers(uid: string): Promise<PrayerRemaining[]> {
  const sums: Record<string, number> = {}
  for (const row of await ledger<{ prayer: string; amount: number }>("prayer_ledger", "prayer, amount", uid)) {
    sums[row.prayer] = (sums[row.prayer] ?? 0) + Number(row.amount ?? 0)
  }
  return PRAYERS.map((prayer) => {
    const remaining = sums[prayer] ?? 0
    return { prayer, remaining, displayRemaining: Math.max(0, remaining) }
  })
}

async function fetchFasting(uid: string): Promise<FastingRemaining> {
  const rows = await ledger<{ amount: number }>("fasting_ledger", "amount", uid)
  const total = rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)
  return { remaining: total, displayRemaining: Math.max(0, total) }
}

// Whether nothing is left to make up, counting what has not been sent yet.
export async function isPaidOff(uid: string): Promise<boolean> {
  const [prayers, fasting] = await Promise.all([fetchPrayers(uid), fetchFasting(uid)])
  const mine = getOps().filter((op) => op.uid === uid)
  return (
    withPrayerOps(prayers, mine).every((row) => row.displayRemaining === 0) &&
    withFastingOps(fasting, mine).displayRemaining === 0
  )
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

// Undefined until the first answer, cached or fetched.
export function usePrayerRemaining(): Accessor<PrayerRemaining[] | undefined> {
  const query = createQuery<PrayerRemaining[]>(() => ({
    queryKey: ["prayer-remaining"],
    initialData: () => cachedData<PrayerRemaining[]>("prayer-remaining"),
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<PrayerRemaining[]> => {
      const { session } = await requireSession()
      const result = await fetchPrayers(session.user.id)
      writeCache("prayer-remaining", result)
      return result
    },
  }))
  const pending = usePendingOps()
  return createMemo(() => {
    const { data } = query()
    return data && withPrayerOps(data, pending())
  })
}

async function fetchDayLog(dateKey: string): Promise<DayEntry[]> {
  const { supabase, session } = await requireSession()
  const { start, end } = wibDayRange(dateKey)
  const { data, error } = await supabase
    .from("prayer_ledger")
    .select("prayer, anchor")
    .eq("user_id", session.user.id)
    .eq("entry_type", "qadha")
    .gte("logged_at", start)
    .lte("logged_at", end)
    .order("logged_at", { ascending: true })
  if (error) throw error
  return (data ?? []).map((r: { prayer: string; anchor: string | null }) => ({
    prayer: r.prayer as Prayer,
    anchor: r.anchor as Prayer | null,
  }))
}

// The same as useTodayPrayerLog, for code outside the screen.
export function todayQadha(): DayEntry[] {
  const dateKey = wibDateKey()
  const uid = readStoredSession()?.user.id
  const pending = getOps().filter((op) => op.uid === uid)
  return withDayOps(queryClient.getQueryData<DayEntry[]>(["prayer-today", dateKey]) ?? [], pending, dateKey)
}

export function useTodayPrayerLog(): Accessor<DayEntry[]> {
  const dateKey = wibDateStr()
  const query = createQuery<DayEntry[]>(() => ({
    queryKey: ["prayer-today", dateKey],
    initialData: () => {
      const cached = cachedData<{ dateKey: string; entries?: DayEntry[] }>("prayer-today")
      return cached?.dateKey === dateKey ? cached.entries : undefined
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const entries = await fetchDayLog(dateKey)
      writeCache("prayer-today", { dateKey, entries })
      return entries
    },
  }))
  const pending = usePendingOps()
  // Pending logs count even before the server answers, so "logged today" is instant.
  return createMemo(() => withDayOps(query().data ?? [], pending(), dateKey))
}

// Undefined while loading, or when no day is asked for.
export function useDatePrayerLog(dateKey: Accessor<string | null>): Accessor<DayEntry[] | undefined> {
  const query = createQuery<DayEntry[]>(() => ({
    queryKey: ["prayer-date", dateKey()],
    enabled: !!dateKey(),
    queryFn: () => fetchDayLog(dateKey()!),
  }))
  const pending = usePendingOps()
  return createMemo(() => {
    const { data } = query()
    const key = dateKey()
    return data && key ? withDayOps(data, pending(), key) : undefined
  })
}

export function useFastingRemaining(): Accessor<FastingRemaining | undefined> {
  const query = createQuery<FastingRemaining>(() => ({
    queryKey: ["fasting-remaining"],
    initialData: () => cachedData<FastingRemaining>("fasting-remaining"),
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const { session } = await requireSession()
      const result = await fetchFasting(session.user.id)
      writeCache("fasting-remaining", result)
      return result
    },
  }))
  const pending = usePendingOps()
  return createMemo(() => {
    const { data } = query()
    return data && withFastingOps(data, pending())
  })
}
