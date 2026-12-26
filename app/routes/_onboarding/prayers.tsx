import { createMemo, createSignal, For, Show, snapshot } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { createPhases, PrayerPhases, type PrayerPhaseData } from "~/components/onboarding/PhaseEditor"
import { Step, Total } from "~/components/onboarding/Step"
import { Field, Input, Radio } from "~/components/ui/field"
import { TabsContent, TabsList, TabsRoot } from "~/components/ui/tabs"
import { prayerBaselineForPhase } from "~/lib/calculations"
import { t } from "~/lib/i18n"
import { balighYearOf, getAnswers, saveAnswers } from "~/lib/onboarding"
import { PRAYERS, type Prayer } from "~/lib/queries/use-remaining"

const QUICK_METHODS = [
  { value: "years", label: "onboarding.prayers.byYears", unit: "onboarding.prayers.unitYears", days: 365 },
  { value: "months", label: "onboarding.prayers.byMonths", unit: "onboarding.prayers.unitMonths", days: 30 },
  { value: "days", label: "onboarding.prayers.byDays", unit: "onboarding.prayers.unitDays", days: 1 },
] as const
type QuickMethod = (typeof QUICK_METHODS)[number]["value"] | "exact"

const count = (value: string) => Math.max(0, Number(value) || 0)

export default function Prayers() {
  const navigate = useNavigate()
  const answers = getAnswers()
  const profile = { gender: answers.gender ?? "male", avgPeriodDays: answers.avgPeriodDays }

  const [mode, setMode] = createSignal("phase")
  const source = createPhases<PrayerPhaseData>(balighYearOf(answers), {
    pattern: "completely_missed",
    missedPct: 100,
  })
  const phasePerPrayer = createMemo(() =>
    source.phases.reduce((sum, p) => sum + prayerBaselineForPhase(p, profile), 0)
  )

  const [quickMethod, setQuickMethod] = createSignal<QuickMethod>("years")
  const [quickValue, setQuickValue] = createSignal("")
  const [exact, setExact] = createSignal<Record<Prayer, string>>({
    subuh: "", zuhur: "", asar: "", maghrib: "", isya: "",
  })
  // Undefined for exact counts, which need no conversion.
  const unit = () => QUICK_METHODS.find((m) => m.value === quickMethod())
  const quickCounts = createMemo(() => {
    const conversion = unit()
    return Object.fromEntries(
      PRAYERS.map((p) => [p, conversion ? Math.round(count(quickValue()) * conversion.days) : count(exact()[p])])
    ) as Record<Prayer, number>
  })
  const quickTotal = () => Object.values(quickCounts()).reduce((sum, n) => sum + n, 0)

  const next = () => {
    saveAnswers(
      mode() === "phase"
        ? { prayerPhases: snapshot(source.phases), prayerDirectCounts: undefined }
        : { prayerDirectCounts: quickCounts(), prayerPhases: undefined }
    )
    navigate("/onboarding/fasting")
  }

  return (
    <Step
      title={t("onboarding.prayers.title")}
      subtitle={t("onboarding.prayers.subtitle")}
      back="/onboarding/baligh"
      onNext={next}
    >
      <TabsRoot value={mode()} onChange={setMode}>
        <TabsList
          tabs={[
            { value: "phase", label: t("onboarding.prayers.tabPhases") },
            { value: "quick", label: t("onboarding.prayers.tabQuick") },
          ]}
        />

        <TabsContent value="phase" class="mt-5 space-y-4 outline-none">
          <p class="text-sm text-muted-foreground">{t("onboarding.prayers.phasesDesc")}</p>
          <PrayerPhases source={source} />
          <Show when={phasePerPrayer() > 0}>
            <Total
              label={t("onboarding.prayers.estimatedTotal")}
              value={phasePerPrayer() * 5}
              note={t("onboarding.prayers.perPrayer", { count: phasePerPrayer() })}
            />
          </Show>
        </TabsContent>

        <TabsContent value="quick" class="mt-5 space-y-4 outline-none">
          <p class="text-sm text-muted-foreground">{t("onboarding.prayers.quickDesc")}</p>
          <fieldset>
            <legend class="sr-only">{t("onboarding.prayers.tabQuick")}</legend>
            <For each={QUICK_METHODS}>
              {(method) => (
                <Radio
                  name="quick"
                  label={t(method.label)}
                  checked={quickMethod() === method.value}
                  onSelect={() => setQuickMethod(method.value)}
                />
              )}
            </For>
            <Radio
              name="quick"
              label={t("onboarding.prayers.exactOption")}
              checked={quickMethod() === "exact"}
              onSelect={() => setQuickMethod("exact")}
            />
          </fieldset>

          <Show
            when={unit()}
            fallback={
              <div class="space-y-2">
                <For each={PRAYERS}>
                  {(prayer) => (
                    <Field inline label={t(`prayers.${prayer}`)}>
                      {(id) => (
                        <Input
                          id={id}
                          type="number"
                          min={0}
                          placeholder="0"
                          value={exact()[prayer]}
                          onInput={(e) => setExact({ ...exact(), [prayer]: e.currentTarget.value })}
                          class="w-32"
                        />
                      )}
                    </Field>
                  )}
                </For>
              </div>
            }
          >
            {(method) => (
              <Field label={t("onboarding.prayers.howMany", { unit: t(method().unit) })}>
                {(id) => (
                  <div class="flex items-center gap-3">
                    <Input
                      id={id}
                      type="number"
                      min={0}
                      placeholder="0"
                      value={quickValue()}
                      onInput={(e) => setQuickValue(e.currentTarget.value)}
                      class="w-32"
                    />
                    <span class="text-sm">{t(method().unit)}</span>
                  </div>
                )}
              </Field>
            )}
          </Show>

          <Show when={quickTotal() > 0}>
            <Total
              label={t("onboarding.prayers.estimatedTotal")}
              value={quickTotal()}
              note={t("onboarding.prayers.prayersAcross")}
            />
          </Show>
        </TabsContent>
      </TabsRoot>
    </Step>
  )
}
