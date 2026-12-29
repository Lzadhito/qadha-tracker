import { getSupabase, readStoredSession } from "./supabase"

// Each guard answers where to go instead, or null to stay. The home page answers from storage
// without waiting, so it also opens offline.
//
// Habits are the app, qadha is optional: "started" means past the habit welcome screen, and
// profiles.onboarded_at means qadha has been set up.
type Destination = string | null

async function currentUid(): Promise<string | undefined> {
  const stored = readStoredSession()
  if (stored) return stored.user.id
  const supabase = await getSupabase()
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id
}

// Throws when the server can't be asked: guessing "not onboarded" would send an existing user
// through onboarding again and add their starting counts twice.
async function fetchOnboardedAt(uid: string): Promise<string | null> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.from("profiles").select("onboarded_at").eq("user_id", uid).maybeSingle()
  if (error) throw error
  return data?.onboarded_at ?? null
}

// onboarded_at is write-once in the DB and uid-keyed, so a cached flag can't go stale.
// Never cleared on sign-out: it stays valid for that uid.
const onboardedFlag = (uid: string) => `qadha:onboarded:${uid}`
const startedFlag = (uid: string) => `qadha:started:${uid}`

const hasStarted = (uid: string) => !!(localStorage.getItem(startedFlag(uid)) || localStorage.getItem(onboardedFlag(uid)))

export function markStarted() {
  const uid = readStoredSession()?.user.id
  if (uid) localStorage.setItem(startedFlag(uid), "1")
}

async function checkQadha(uid: string): Promise<boolean> {
  if (localStorage.getItem(onboardedFlag(uid))) return true
  const onboardedAt = await fetchOnboardedAt(uid)
  if (!onboardedAt) return false
  localStorage.setItem(onboardedFlag(uid), onboardedAt)
  return true
}

// Whether the Qadha tab has been set up.
export function hasQadha(): boolean | Promise<boolean> {
  const stored = readStoredSession()
  if (stored && localStorage.getItem(onboardedFlag(stored.user.id))) return true
  return currentUid().then((uid) => !!uid && checkQadha(uid))
}

// Throws like fetchOnboardedAt, so a failed check doesn't show the welcome screen again.
async function fetchHasHabits(): Promise<boolean> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.from("habits").select("id").limit(1)
  if (error) throw error
  return (data?.length ?? 0) > 0
}

export function requireStarted(): Destination | Promise<Destination> {
  const stored = readStoredSession()
  if (stored && hasStarted(stored.user.id)) return null
  return checkStarted()
}

// People who set up qadha or already have a habit never see the welcome screen.
async function checkStarted(): Promise<Destination> {
  const uid = await currentUid()
  if (!uid) return "/auth/sign-in"
  if (hasStarted(uid) || (await checkQadha(uid))) return null
  if (!(await fetchHasHabits())) return "/welcome"
  localStorage.setItem(startedFlag(uid), "1")
  return null
}

// For the welcome screen itself.
export async function requireNew(): Promise<Destination> {
  const to = await checkStarted()
  if (to === "/welcome") return null
  return to ?? "/habits"
}

// For the qadha setup, which must not run twice.
export async function requireUnonboarded(): Promise<Destination> {
  const uid = await currentUid()
  if (!uid) return "/auth/sign-in"
  return (await fetchOnboardedAt(uid)) ? "/log" : null
}
