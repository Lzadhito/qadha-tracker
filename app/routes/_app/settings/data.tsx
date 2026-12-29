import { createSignal } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { toast } from "solid-sonner"
import { Page } from "~/components/screens"
import { Button } from "~/components/ui/button"
import { ConfirmButton } from "~/components/ui/confirm-dialog"
import { signOut } from "~/lib/auth"
import { t } from "~/lib/i18n"
import { getLocalProfile } from "~/lib/local-profile"
import { getSupabase } from "~/lib/supabase"

const PAGE = 1000 // Supabase returns at most this many rows per request

// Every row, or an error: a file with rows silently missing would look complete.
async function allRows(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>) {
  const rows: unknown[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE) return rows
  }
}

async function exportData() {
  const supabase = await getSupabase()
  const { data } = await supabase.auth.getSession()
  if (!data.session) return

  const uid = data.session.user.id
  // Only this user's own rows: a shared group's other members are not theirs to export.
  const own = (table: string, order: string) =>
    allRows((from, to) => {
      let query = supabase.from(table).select("*").eq("user_id", uid)
      for (const column of order.split(",")) query = query.order(column)
      return query.range(from, to)
    })
  const [profile, prayerLedger, fastingLedger, habits, habitLogs, sharedHabitLogs, reflections] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", uid).single(),
    own("prayer_ledger", "id"),
    own("fasting_ledger", "id"),
    own("habits", "id"),
    own("habit_logs", "day,habit_id"),
    own("habit_member_logs", "day,habit_id"),
    // Missing until migration 13 has run, which must not stop the export of the rest.
    own("habit_reflections", "day,habit_id").catch((error: { code?: string }) => {
      if (error.code === "PGRST205") return []
      throw error
    }),
  ])

  const json = JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      local_profile: getLocalProfile(),
      profile: profile.data,
      prayer_ledger: prayerLedger,
      fasting_ledger: fastingLedger,
      habits,
      habit_logs: habitLogs,
      habit_member_logs: sharedHabitLogs,
      habit_reflections: reflections,
    },
    null,
    2
  )

  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `istiqamah-export-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export default function Data() {
  const navigate = useNavigate()
  const [exporting, setExporting] = createSignal(false)

  const handleExport = async () => {
    setExporting(true)
    try {
      await exportData()
    } catch {
      toast.error(t("data.exportFailed"))
    } finally {
      setExporting(false)
    }
  }

  const handleDelete = async () => {
    try {
      // Cascade-deletes the user's data and the auth.users row.
      const supabase = await getSupabase()
      const { error } = await supabase.rpc("delete_account")
      if (error) throw error
      await signOut()
      navigate("/auth/sign-in")
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <Page title={t("data.title")} back="/settings">
      <div class="space-y-3 leading-relaxed">
        <p>{t("data.intro1")}</p>
        <p>{t("data.intro2")}</p>
        <p>{t("data.intro3")}</p>
      </div>
      <div class="space-y-4">
        <Button variant="outline" class="w-full" onClick={handleExport} disabled={exporting()}>
          {exporting() ? t("data.exporting") : t("data.export")}
        </Button>
        <ConfirmButton
          label={t("data.deleteAccount")}
          title={t("data.deleteConfirm")}
          description={t("data.deleteDescription")}
          confirmLabel={t("data.deleteEverything")}
          busyLabel={t("data.deleting")}
          onConfirm={handleDelete}
        />
      </div>
    </Page>
  )
}
