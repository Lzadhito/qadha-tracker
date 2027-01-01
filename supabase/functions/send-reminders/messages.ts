// The words of a notification. No Deno or npm imports, so the app's tests can run it.

export interface DueHabit {
  habit_id: string
  name: string
  // Another app marks it, so it may be done without Istiqamah knowing yet
  ask: boolean
  // A checklist: how many are not ticked
  items_left: number | null
}

export interface Notice {
  title: string
  body: string
  tag: string
  url: string
}

type Locale = "id" | "en"

const words = {
  id: {
    time: "Sudah waktunya.",
    ask: "Sudah dikerjakan?",
    left: (n: number) => `${n} lagi belum dicentang.`,
    hidden: "Ada habit yang menunggu.",
    many: (n: number) => `${n} habit menunggu`,
    test: "Notifikasi percobaan berhasil.",
  },
  en: {
    time: "It is time.",
    ask: "Have you done it?",
    left: (n: number) => `${n} still to tick.`,
    hidden: "A habit is waiting.",
    many: (n: number) => `${n} habits are waiting`,
    test: "The test notification works.",
  },
}

const APP = "Istiqamah"
const line = (habit: DueHabit, locale: Locale) =>
  habit.items_left ? words[locale].left(habit.items_left) : habit.ask ? words[locale].ask : words[locale].time

// One notification for everything due at the same moment.
export function notice(habits: DueHabit[], locale: Locale, hideNames: boolean, slot: string): Notice {
  const w = words[locale]
  const base = { tag: `habits-${slot}`, url: "/habits" }
  if (hideNames) return { ...base, title: APP, body: habits.length > 1 ? w.many(habits.length) : w.hidden }
  if (habits.length === 1) return { ...base, title: habits[0].name, body: line(habits[0], locale) }
  return { ...base, title: w.many(habits.length), body: habits.map((h) => h.name).join(", ") }
}

export function testNotice(locale: Locale): Notice {
  return { title: APP, body: words[locale].test, tag: "test", url: "/" }
}

// Where browsers' push services live. A test can be asked for without signing in, so it only goes there.
const PUSH_HOSTS = ["fcm.googleapis.com", ".google.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"]

export function isPushService(endpoint: string): boolean {
  try {
    const { protocol, hostname, port } = new URL(endpoint)
    return protocol === "https:" && !port && PUSH_HOSTS.some((host) => (host.startsWith(".") ? hostname.endsWith(host) : hostname === host))
  } catch {
    return false
  }
}
