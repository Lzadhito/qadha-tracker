import { createSignal } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { Page } from "~/components/screens"
import { Button } from "~/components/ui/button"
import { ConfirmButton } from "~/components/ui/confirm-dialog"
import { signOut } from "~/lib/auth"
import { t } from "~/lib/i18n"
import { getLocalProfile } from "~/lib/local-profile"
import { getSupabase } from "~/lib/supabase"

async function exportData() {
  const supabase = await getSupabase()
  const { data } = await supabase.auth.getSession()
  if (!data.session) return

  const uid = data.session.user.id
  const [profile, prayerLedger, fastingLedger] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", uid).single(),
    supabase.from("prayer_ledger").select("*").eq("user_id", uid),
    supabase.from("fasting_ledger").select("*").eq("user_id", uid),
  ])

  const json = JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      local_profile: getLocalProfile(),
      profile: profile.data,
      prayer_ledger: prayerLedger.data,
      fasting_ledger: fastingLedger.data,
    },
    null,
    2
  )

  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `qadha-tracker-export-${new Date().toISOString().slice(0, 10)}.json`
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
