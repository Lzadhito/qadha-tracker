import { describe, expect, it, vi, beforeEach } from "vitest"
import { hasQadha, markStarted, requireNew, requireStarted, requireUnonboarded } from "../app/lib/guards"

const supabase = vi.hoisted(() => ({
  auth: { getSession: vi.fn() },
  from: vi.fn(),
}))

vi.mock("../app/lib/supabase", () => ({
  getSupabase: async () => supabase,
  readStoredSession: vi.fn(),
}))

import { readStoredSession } from "../app/lib/supabase"

const UID = "user-1"
const FLAG = `qadha:onboarded:${UID}`
const session = { user: { id: UID } }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session } } as never)
  vi.mocked(readStoredSession).mockReturnValue(null)
})

const STARTED = `qadha:started:${UID}`

// One profile row (or none) and the user's habits.
function server(
  data: { onboarded_at: string | null } | null,
  habits: { id: string }[] = [],
  error: unknown = null
) {
  vi.mocked(supabase.from).mockImplementation(
    (table: string) =>
      (table === "habits"
        ? { select: () => ({ limit: async () => ({ data: habits, error }) }) }
        : { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }) as never
  )
}
const profile = server

describe("requireStarted", () => {
  it("answers at once for someone who set up qadha before, without the network", () => {
    vi.mocked(readStoredSession).mockReturnValue(session as never)
    localStorage.setItem(FLAG, "2026-08-01T00:00:00Z")
    expect(requireStarted()).toBeNull()
    expect(supabase.auth.getSession).not.toHaveBeenCalled()
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("answers at once after the welcome screen", () => {
    vi.mocked(readStoredSession).mockReturnValue(session as never)
    markStarted()
    expect(requireStarted()).toBeNull()
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("lets an existing qadha user in on a new device and caches it", async () => {
    server({ onboarded_at: "2026-08-01T00:00:00Z" })
    expect(await requireStarted()).toBeNull()
    expect(localStorage.getItem(FLAG)).toBe("2026-08-01T00:00:00Z")
  })

  it("lets in someone who already has a habit", async () => {
    server({ onboarded_at: null }, [{ id: "h1" }])
    expect(await requireStarted()).toBeNull()
    expect(localStorage.getItem(STARTED)).toBe("1")
    expect(localStorage.getItem(FLAG)).toBeNull()
  })

  it("leads a new user to the welcome screen", async () => {
    server({ onboarded_at: null })
    expect(await requireStarted()).toBe("/welcome")
    expect(await requireNew()).toBeNull()
  })

  it("keeps the welcome screen from someone past it", async () => {
    server({ onboarded_at: "2026-08-01T00:00:00Z" })
    expect(await requireNew()).toBe("/habits")
  })

  it("leads to sign-in without a session", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null } } as never)
    expect(await requireStarted()).toBe("/auth/sign-in")
  })

  it("does not guess when the server can't be asked", async () => {
    server(null, [], new Error("offline"))
    await expect(requireStarted()).rejects.toThrow("offline")
  })
})

describe("hasQadha", () => {
  it("is false until qadha is set up, even after the welcome screen", async () => {
    vi.mocked(readStoredSession).mockReturnValue(session as never)
    markStarted()
    server({ onboarded_at: null })
    expect(await hasQadha()).toBe(false)
  })

  it("answers at once from the cached flag", () => {
    vi.mocked(readStoredSession).mockReturnValue(session as never)
    localStorage.setItem(FLAG, "2026-08-01T00:00:00Z")
    expect(hasQadha()).toBe(true)
  })
})

describe("requireUnonboarded", () => {
  it("leads an onboarded user home", async () => {
    profile({ onboarded_at: "2026-08-01T00:00:00Z" })
    expect(await requireUnonboarded()).toBe("/log")
  })

  it("lets a new user in", async () => {
    profile(null)
    expect(await requireUnonboarded()).toBeNull()
  })

  it("leads to sign-in without a session", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null } } as never)
    expect(await requireUnonboarded()).toBe("/auth/sign-in")
  })
})
