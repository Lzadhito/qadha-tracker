import { addDays, currentHabits, fillDays, type HabitLink } from "~/lib/habits"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { wibDateKey } from "~/lib/wib"

// Habits that another app fills in. Each app is asked, with this app's sign-in, on which days its
// user was active; it finds them by their Google email, so both apps need the same Google account.

const SIDE_QUEST_DAYS = import.meta.env.VITE_SIDE_QUEST_DAYS_URL as string | undefined
const NAFAHAT_DAYS = "https://nafahat.lzadhito.com/api/istiqamah"

export const LINKS: Record<HabitLink, { app: string; open: string; days?: string }> = {
  workout: { app: "Side Quest", open: "https://sidequest.lzadhito.com/today", days: SIDE_QUEST_DAYS },
  arabic: { app: "Nafahat", open: "https://nafahat.lzadhito.com/#/kata/belajar/lanjut", days: NAFAHAT_DAYS },
  sirah: { app: "Nafahat", open: "https://nafahat.lzadhito.com/#/sirah", days: NAFAHAT_DAYS },
}

// Far enough back for something done offline and sent days later.
const DAYS_BACK = 14
const REQUEST_TIMEOUT_MS = 10_000

// Marks the days the other apps report. An app that cannot be reached is skipped until next time.
export async function pullLinkedDays(): Promise<void> {
  const linked = () => currentHabits().habits.filter((h) => h.link)
  const urls = new Set(linked().flatMap((h) => LINKS[h.link!]?.days ?? []))
  if (urls.size === 0) return
  const { data } = await (await getSupabase()).auth.getSession()
  const session = data.session
  if (!session) return
  const since = addDays(wibDateKey(), -DAYS_BACK)
  await Promise.all(
    [...urls].map(async (url) => {
      const days = await askDays(`${url}?since=${since}`, session.access_token).catch(() => undefined)
      // Signed out or switched account while asking
      if (!days || readStoredSession()?.user.id !== session.user.id) return
      for (const habit of linked()) {
        const found = LINKS[habit.link!]?.days === url ? days[habit.link!] : undefined
        if (Array.isArray(found)) fillDays(habit.id, found.filter((day) => day >= since))
      }
    })
  )
}

async function askDays(url: string, token: string): Promise<Partial<Record<HabitLink, string[]>>> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`${response.status}`)
  return response.json()
}
