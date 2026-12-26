import { useEffect, useState, useSyncExternalStore } from "react"
import { readStoredSession } from "./supabase"
import {
  DEFAULT_HABITS,
  EMPTY_DAY,
  type HabitData,
  type HabitDay,
} from "./habits"
import { wibDateKey } from "./wib"

// Habits live only in this browser, like the rest of the sensitive personal data (see README).
// Keyed by user so two accounts on one device don't mix.
const keyFor = (uid: string) => `qadha:habits:${uid}`
const currentKey = () => keyFor(readStoredSession()?.user.id ?? "anonymous")

// Cached so useSyncExternalStore gets a stable snapshot.
let cache: { key: string; data: HabitData } | undefined
const listeners = new Set<() => void>()

function read(key: string): HabitData {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...DEFAULT_HABITS, ...JSON.parse(raw) } : DEFAULT_HABITS
  } catch {
    return DEFAULT_HABITS
  }
}

export function getHabits(): HabitData {
  const key = currentKey()
  if (cache?.key !== key) cache = { key, data: read(key) }
  return cache.data
}

// Returns false when the browser refused to store the change (it then lasts for this visit only).
export function updateHabits(fn: (current: HabitData) => HabitData): boolean {
  const key = currentKey()
  const data = fn(getHabits())
  cache = { key, data }
  let saved = true
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    saved = false
  }
  listeners.forEach((l) => l())
  return saved
}

export function updateDay(dateKey: string, patch: Partial<HabitDay>): boolean {
  return updateHabits((h) => ({
    ...h,
    days: {
      ...h.days,
      [dateKey]: { ...EMPTY_DAY, ...h.days[dateKey], ...patch },
    },
  }))
}

export function clearHabits() {
  localStorage.removeItem(currentKey())
  cache = undefined
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

if (typeof window !== "undefined") {
  // Another tab wrote (or cleared) habits: drop the copy so the next read is fresh.
  window.addEventListener("storage", (e) => {
    if (e.key !== null && e.key !== cache?.key) return
    cache = undefined
    listeners.forEach((l) => l())
  })
}

export function useHabits(): HabitData {
  return useSyncExternalStore(subscribe, getHabits, () => DEFAULT_HABITS)
}

// Today's key, kept current: an installed app can stay open past midnight.
export function useToday(): string {
  const [today, setToday] = useState(() => wibDateKey())
  useEffect(() => {
    const refresh = () => setToday(wibDateKey())
    const timer = setInterval(refresh, 30_000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])
  return today
}
