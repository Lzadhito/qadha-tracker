import { describe, expect, it, vi, beforeEach } from "vitest"
import { requireOnboarded, requireUnonboarded } from "../app/lib/guards"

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

const profile = (data: { onboarded_at: string | null } | null, error: unknown = null) =>
  vi.mocked(supabase.from).mockReturnValue({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }),
  } as never)

describe("requireOnboarded", () => {
  it("answers at once from the stored session and flag, without the network", () => {
    vi.mocked(readStoredSession).mockReturnValue(session as never)
    localStorage.setItem(FLAG, "2026-08-01T00:00:00Z")
    expect(requireOnboarded()).toBeNull()
    expect(supabase.auth.getSession).not.toHaveBeenCalled()
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("skips the profiles fetch when the onboarded flag is cached", async () => {
    localStorage.setItem(FLAG, "2026-08-01T00:00:00Z")
    expect(await requireOnboarded()).toBeNull()
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("caches the flag after a confirmed fetch", async () => {
    profile({ onboarded_at: "2026-08-01T00:00:00Z" })
    expect(await requireOnboarded()).toBeNull()
    expect(localStorage.getItem(FLAG)).toBe("2026-08-01T00:00:00Z")
  })

  it("leads to onboarding when no flag and not onboarded", async () => {
    profile({ onboarded_at: null })
    expect(await requireOnboarded()).toBe("/onboarding/basics")
    expect(localStorage.getItem(FLAG)).toBeNull()
  })

  it("leads to sign-in without a session", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null } } as never)
    expect(await requireOnboarded()).toBe("/auth/sign-in")
  })

  it("does not guess when the profile can't be fetched", async () => {
    profile(null, new Error("offline"))
    await expect(requireOnboarded()).rejects.toThrow("offline")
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
