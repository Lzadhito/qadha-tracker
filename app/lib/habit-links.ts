import { addDays, addHabit, currentHabits, fillDays, joinLearning, linkOf, type Habit, type AppLink, type HabitLink } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { hasQadha } from "~/lib/guards"
import { pullPaidOff, pullQadhaDays, qadhaHabit } from "~/lib/qadha-habit"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { wibDateKey } from "~/lib/wib"

// Habits that another app fills in. Each app is asked, with this app's sign-in, on which days its
// user was active; it finds them by their Google email, so both apps need the same Google account.
// The first time an app reports days for a link, its habit is added here with the whole history.

// Empty turns the link off (tests); not set uses the live Side Quest.
const SIDE_QUEST_DAYS: string =
  import.meta.env.VITE_SIDE_QUEST_DAYS_URL ?? "https://jlgigigoegsdxcxlkiri.supabase.co/functions/v1/workout-days"
const NAFAHAT_DAYS = "https://nafahat.lzadhito.com/api/istiqamah"

interface LinkInfo {
  app: string
  icon: string
  // Where someone new begins. Side Quest also works without an account, but then it cannot report
  // the days, so they start at its sign-in, which opens the app when they are signed in already.
  start: string
  // Where to do it. `label` names the activity when there is a choice (habits.activity.*).
  open: { url: string; label?: string }[]
  // Answers GET ?since=yyyy-MM-dd with { <key>: [days] }; everything there is without `since`
  days?: string
  // The keys of the answer. Either one makes the day done.
  keys: string[]
  // The days it is due when added; missing = every day
  weekdays?: number[]
}

export const LINKS: Record<AppLink, LinkInfo> = {
  workout: {
    app: "Side Quest",
    icon: "/side-quest.svg",
    start: "https://sidequest.lzadhito.com/login",
    open: [{ url: "https://sidequest.lzadhito.com/today" }],
    days: SIDE_QUEST_DAYS,
    keys: ["workout"],
    weekdays: [1, 3, 5],
  },
  nafahat: {
    app: "Nafahat",
    icon: "/nafahat.svg",
    start: "https://nafahat.lzadhito.com/",
    open: [
      { url: "https://nafahat.lzadhito.com/#/kata/belajar/lanjut", label: "mufradat" },
      { url: "https://nafahat.lzadhito.com/#/sirah", label: "sirah" },
    ],
    days: NAFAHAT_DAYS,
    keys: ["arabic", "sirah"],
  },
}

type LinkedDays = Record<string, string[] | undefined>

// Far enough back for something done offline and sent days later.
const DAYS_BACK = 14
const REQUEST_TIMEOUT_MS = 10_000

let running: Promise<void> | undefined

// Brings in the days the other apps report. An app that cannot be reached is skipped until next
// time. `sync` uploads what was added. One pull at a time, so an older answer cannot bring back a
// habit that was removed meanwhile.
export function pullLinkedDays(sync: () => Promise<void>): Promise<void> {
  running ??= pull(sync).finally(() => {
    running = undefined
  })
  return running
}

async function pull(sync: () => Promise<void>): Promise<void> {
  const supabase = await getSupabase()
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session) return
  const uid = session.user.id
  joinLearning(uid, t("habits.presets.nafahat"))
  const { data: rows, error } = await supabase
    .from("habit_imports")
    .select("link")
    .eq("user_id", uid)
    .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT_MS))
  // Without knowing what was imported before, only the habits that are here get their recent days.
  const imported = error ? undefined : new Set((rows as { link: string }[]).map((row) => row.link))
  await pullQadha(uid, imported, sync).catch(() => {}) // offline: next time
  // An Arabic or sirah habit that was brought in and removed stays removed.
  const removedBefore =
    (imported?.has("arabic") || imported?.has("sirah")) && !currentHabits().habits.some((h) => linkOf(h) === "nafahat")
  const isNew = (link: AppLink) =>
    imported !== undefined && !imported.has(link) && !(link === "nafahat" && removedBefore)

  const today = wibDateKey()
  const recent = addDays(today, -DAYS_BACK)
  const byUrl = new Map<string, AppLink[]>()
  for (const link of Object.keys(LINKS) as AppLink[]) {
    const url = LINKS[link].days
    if (url && (isNew(link) || currentHabits().habits.some((h) => linkOf(h) === link))) {
      byUrl.set(url, [...(byUrl.get(url) ?? []), link])
    }
  }

  await Promise.all(
    [...byUrl].map(async ([url, links]) => {
      const all = links.some(isNew)
      const days = await askDays(all ? url : `${url}?since=${recent}`, session.access_token).catch(() => undefined)
      // Signed out or switched account while asking
      const sameUser = () => readStoredSession()?.user.id === uid
      if (!days || !sameUser()) return
      const done: AppLink[] = []
      for (const link of links) {
        const found = LINKS[link].keys.map((key) => days[key])
        if (!found.every((list) => Array.isArray(list))) continue
        const past = [...new Set(found.flat())].filter((day) => day <= today).sort()
        if (isNew(link) && past.length > 0) {
          bringIn(link, past, uid, await habitIdFor(uid, link))
          done.push(link)
        }
        for (const habit of currentHabits().habits.filter((h) => linkOf(h) === link)) {
          fillDays(habit.id, past.filter((day) => day >= recent))
        }
      }
      if (done.length === 0) return
      // Only what reached the server counts as imported; until then the next pull tries again.
      await sync()
      if (!sameUser() || done.some(isUnsent)) return
      await supabase
        .from("habit_imports")
        .upsert(done.map((link) => ({ user_id: uid, link })), { onConflict: "user_id,link", ignoreDuplicates: true })
        .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT_MS))
    })
  )
}

// Whoever had set up qadha before it became a habit gets the habit once, or the qadha page would be
// gone for them. It starts today: with all its history, past days that were complete would no longer be.
async function pullQadha(uid: string, imported: Set<string> | undefined, sync: () => Promise<void>) {
  if (imported && !imported.has("qadha") && (await hasQadha())) {
    if (readStoredSession()?.user.id !== uid) return
    if (!qadhaHabit(uid)) {
      addHabit({ name: t("habits.presets.qadha"), kind: "check", link: "qadha" }, undefined, await habitIdFor(uid, "qadha"))
    }
    await sync()
    if (readStoredSession()?.user.id === uid && !isUnsent("qadha")) {
      const supabase = await getSupabase()
      await supabase
        .from("habit_imports")
        .upsert([{ user_id: uid, link: "qadha" }], { onConflict: "user_id,link", ignoreDuplicates: true })
        .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT_MS))
    }
  }
  await pullQadhaDays(uid)
  if (await hasQadha()) await pullPaidOff(uid)
}

// The habits that hold this user's own days: theirs, or a shared one that each member does. A
// habit someone else shared to be done once by anyone does not get this user's whole history.
export const holdsMine = (habit: Habit, uid: string) => (habit.ownerId ?? uid) === uid || !!habit.each

function bringIn(link: AppLink, days: string[], uid: string, newId: string) {
  let habits = currentHabits().habits.filter((h) => linkOf(h) === link && holdsMine(h, uid))
  if (habits.length === 0) {
    const name = t(`habits.presets.${link}`)
    habits = [addHabit({ name, kind: "check", link, weekdays: LINKS[link].weekdays }, undefined, newId)]
    void import("solid-sonner").then(({ toast }) =>
      toast.success(t("habits.broughtIn", { name }), { description: t("habits.broughtInHint", { app: LINKS[link].app }) })
    )
  }
  for (const habit of habits) fillDays(habit.id, days)
}

function isUnsent(link: HabitLink): boolean {
  const { habits, pending = {} } = currentHabits()
  const ids = habits.filter((h) => linkOf(h) === link).map((h) => h.id)
  return Object.keys(pending).some((key) => ids.some((id) => key.endsWith(`:${id}`)))
}

// The same for every device of a user, so two that add the habit at once make one.
async function habitIdFor(uid: string, link: HabitLink): Promise<string> {
  const bytes = new TextEncoder().encode(`istiqamah:${uid}:${link}`)
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16)
  hash[6] = (hash[6] & 0x0f) | 0x80 // UUID version 8: custom
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("")
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
}

async function askDays(url: string, token: string): Promise<LinkedDays> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`${response.status}`)
  return response.json()
}
