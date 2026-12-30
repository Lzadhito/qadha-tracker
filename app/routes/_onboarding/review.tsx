import { createSignal, For, Show } from "solid-js"
import { track } from "~/lib/analytics"
import { useNavigate } from "@solidjs/router"
import { Step, Total } from "~/components/onboarding/Step"
import { fastingBaselineForPhase, prayerBaselineForPhase } from "~/lib/calculations"
import { locale, t } from "~/lib/i18n"
import { saveLocalProfile } from "~/lib/local-profile"
import { clearAnswers, getAnswers, type OnboardingAnswers } from "~/lib/onboarding"
import { queryClient } from "~/lib/query-client"
import { clearCachedRemaining, PRAYERS } from "~/lib/queries/use-remaining"
import { getSupabase } from "~/lib/supabase"

const profileOf = (answers: OnboardingAnswers) => ({
  gender: answers.gender ?? ("male" as const),
  avgPeriodDays: answers.avgPeriodDays,
  avgPeriodInRamadan: answers.avgPeriodInRamadan,
})

// Starting counts, one ledger row per prayer and phase (or per prayer for direct counts).
function prayerBaselines(answers: OnboardingAnswers) {
  const direct = answers.prayerDirectCounts
  const rows = direct
    ? PRAYERS.map((prayer) => ({ prayer, amount: direct[prayer] ?? 0 }))
    : (answers.prayerPhases ?? []).flatMap((phase) => {
        const amount = prayerBaselineForPhase(phase, profileOf(answers))
        return PRAYERS.map((prayer) => ({ prayer, amount }))
      })
  return rows.filter((row) => row.amount > 0)
}

function fastingBaselines(answers: OnboardingAnswers) {
  return (answers.fastingPhases ?? [])
    .map((phase) => ({ amount: fastingBaselineForPhase(phase, profileOf(answers)) }))
    .filter((row) => row.amount > 0)
}

const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0)

// Returns false when there is no session to save to.
async function submit(answers: OnboardingAnswers): Promise<boolean> {
  const supabase = await getSupabase()
  const { data } = await supabase.auth.getSession()
  if (!data.session) return false
  const user_id = data.session.user.id

  // Personal and phase data stays on the device: only the totals below are sent.
  saveLocalProfile({
    gender: answers.gender ?? "male",
    birthYear: answers.birthYear,
    balighAge: answers.balighAge,
    balighCertain: answers.balighCertain,
    avgCycleDays: answers.avgCycleDays,
    avgPeriodDays: answers.avgPeriodDays,
    avgPeriodInRamadan: answers.avgPeriodInRamadan,
    prayerPhases: answers.prayerDirectCounts ? null : (answers.prayerPhases ?? []),
    prayerDirectCounts: answers.prayerDirectCounts ?? null,
    fastingPhases: answers.fastingPhases ?? [],
  })

  // Settings can be changed before qadha is set up, so an existing profile keeps them.
  const existing = await supabase.from("profiles").select("user_id").eq("user_id", user_id).maybeSingle()
  if (existing.error) throw existing.error
  const defaults = existing.data ? {} : { locale: locale(), timezone: "Asia/Jakarta" }

  const { error, data: profile } = await supabase
    .from("profiles")
    .upsert({ user_id, ...defaults, onboarded_at: new Date().toISOString() }, { onConflict: "user_id" })
    .select("onboarded_at")
    .single()
  if (error) throw error
  if (!profile?.onboarded_at) throw new Error(t("onboarding.review.genericError"))

  for (const [table, rows] of [
    ["prayer_ledger", prayerBaselines(answers)],
    ["fasting_ledger", fastingBaselines(answers)],
  ] as const) {
    if (rows.length === 0) continue
    const { error } = await supabase
      .from(table)
      .insert(rows.map((row) => ({ ...row, user_id, entry_type: "baseline" })))
    if (error) throw error
  }
  clearAnswers()
  // The habits page may have read the empty ledger already.
  clearCachedRemaining()
  queryClient.removeQueries()
  return true
}

export default function Review() {
  const navigate = useNavigate()
  const answers = getAnswers()
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      const saved = await submit(answers)
      if (saved) track("onboarding_complete")
      navigate(saved ? "/log" : "/auth/sign-in")
    } catch (err) {
      setError((err as { message?: string } | null)?.message || t("onboarding.review.genericError"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Step
      title={t("onboarding.review.title")}
      subtitle={t("onboarding.review.subtitle")}
      back={answers.gender === "female" ? "/onboarding/menstruation" : "/onboarding/fasting"}
      backLabel={t("onboarding.review.adjust")}
      nextLabel={busy() ? t("onboarding.review.submitting") : t("onboarding.review.confirm")}
      busy={busy()}
      onNext={confirm}
    >
      <Total label={t("onboarding.review.totalPrayer")} value={sum(prayerBaselines(answers))}>
        <Show when={answers.prayerDirectCounts}>
          {(counts) => (
            <ul class="mt-2 text-sm text-muted-foreground">
              <For each={PRAYERS}>
                {(prayer) => (
                  <li>
                    {t(`prayers.${prayer}`)}: {counts()[prayer].toLocaleString()}
                  </li>
                )}
              </For>
            </ul>
          )}
        </Show>
      </Total>
      <Total
        label={t("onboarding.review.totalFasting")}
        value={sum(fastingBaselines(answers))}
        note={t("onboarding.review.days")}
      />
      <Show when={error()}>
        <p role="alert" class="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error()}
        </p>
      </Show>
      <p class="text-sm text-muted-foreground">{t("onboarding.review.adjustLater")}</p>
    </Step>
  )
}
