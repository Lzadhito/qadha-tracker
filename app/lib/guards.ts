import { getSupabase, readStoredSession } from "./supabase"

// Each guard answers where to go instead, or null to stay. The home page answers from storage
// without waiting, so it also opens offline.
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

export function requireOnboarded(): Destination | Promise<Destination> {
  const stored = readStoredSession()
  if (stored && localStorage.getItem(onboardedFlag(stored.user.id))) return null
  return checkOnboarded()
}

async function checkOnboarded(): Promise<Destination> {
  const uid = await currentUid()
  if (!uid) return "/auth/sign-in"
  if (localStorage.getItem(onboardedFlag(uid))) return null
  const onboardedAt = await fetchOnboardedAt(uid)
  if (!onboardedAt) return "/onboarding/basics"
  localStorage.setItem(onboardedFlag(uid), onboardedAt)
  return null
}

export async function requireUnonboarded(): Promise<Destination> {
  const uid = await currentUid()
  if (!uid) return "/auth/sign-in"
  return (await fetchOnboardedAt(uid)) ? "/log" : null
}
