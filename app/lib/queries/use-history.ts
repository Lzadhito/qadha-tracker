import type { Accessor } from "solid-js"
import { toast } from "solid-sonner"
import { t } from "~/lib/i18n"
import { queryClient } from "~/lib/query-client"
import { pullQadhaDays } from "~/lib/qadha-habit"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { createInfiniteQuery, createQuery } from "./create-query"

export type ObligationType = "all" | "prayer" | "fasting"
export type EntryType = "all" | "qadha" | "miss" | "adjustment"

const PAGE_SIZE = 50

export interface HistoryEntry {
  id: string
  obligation: "prayer" | "fasting"
  prayer?: string
  anchor?: string | null
  entry_type: string
  amount: number
  logged_at: string
  fasted_on?: string | null
}

const COLUMNS = {
  prayer: "id, prayer, anchor, entry_type, amount, logged_at",
  fasting: "id, entry_type, amount, fasted_on, logged_at",
}

async function fetchPage(obligation: "prayer" | "fasting", entryType: EntryType, page: number): Promise<HistoryEntry[]> {
  const supabase = await getSupabase()
  let q = supabase
    .from(`${obligation}_ledger`)
    .select(COLUMNS[obligation])
    .neq("entry_type", "baseline")
    .order("logged_at", { ascending: false })
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
  if (entryType !== "all") q = q.eq("entry_type", entryType)
  const { data, error } = await q
  if (error) throw error
  return (data as unknown as Omit<HistoryEntry, "obligation">[]).map((r) => ({ ...r, obligation }))
}

export function useHistory(obligation: Accessor<ObligationType>, entryType: Accessor<EntryType>) {
  return createInfiniteQuery<HistoryEntry[]>(() => {
    const type = obligation()
    const kind = entryType()
    return {
      queryKey: ["history", type, kind],
      queryFn: async ({ pageParam }) => {
        const pages = await Promise.all(
          (["prayer", "fasting"] as const)
            .filter((o) => type === "all" || type === o)
            .map((o) => fetchPage(o, kind, pageParam as number))
        )
        return pages.flat().sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime())
      },
      initialPageParam: 0,
      getNextPageParam: (lastPage, allPages) => (lastPage.length >= PAGE_SIZE ? allPages.length : undefined),
    }
  })
}

export function useHistoryEntry(key: Accessor<{ id: string; obligation: "prayer" | "fasting" } | null>) {
  return createQuery<HistoryEntry>(() => {
    const entry = key()
    return {
      queryKey: ["history-entry", entry?.obligation, entry?.id],
      enabled: !!entry,
      queryFn: async () => {
        const { id, obligation } = entry!
        const supabase = await getSupabase()
        const { data, error } = await supabase
          .from(`${obligation}_ledger`)
          .select(COLUMNS[obligation])
          .eq("id", id)
          .single()
        if (error) throw error
        return { ...(data as unknown as Omit<HistoryEntry, "obligation">), obligation }
      },
    }
  })
}

// Returns whether the entry was deleted; a failure is shown in a toast.
export async function deleteEntry({ id, obligation }: { id: string; obligation: "prayer" | "fasting" }): Promise<boolean> {
  const supabase = await getSupabase()
  const { error } = await supabase.from(`${obligation}_ledger`).delete().eq("id", id)
  if (error) {
    toast.error(t("history.deleteFailed"))
    return false
  }
  for (const key of ["history", "month-qadha", "prayer-remaining", "fasting-remaining", "prayer-today", "prayer-date"]) {
    queryClient.invalidateQueries({ queryKey: [key] })
  }
  const uid = readStoredSession()?.user.id
  if (uid) pullQadhaDays(uid).catch(() => {}) // the next pull corrects the habit
  return true
}
