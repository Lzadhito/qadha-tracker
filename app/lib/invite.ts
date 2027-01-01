// Joining a group from a link: the code is kept on this phone while Google sign-in is away.

const KEY = "qadha:invite"
// Long enough to sign in; after that, a later sign-in does not join by surprise.
const KEEP_MS = 60 * 60 * 1000

export const inviteLink = (code: string) => `${window.location.origin}/join/${code}`

export function savePendingInvite(code: string) {
  localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }))
}

export function pendingInvite(): string | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { code: string; at: number } | null
    return saved && Date.now() - saved.at < KEEP_MS ? saved.code : undefined
  } catch {
    return undefined
  }
}

export const clearPendingInvite = () => localStorage.removeItem(KEY)
