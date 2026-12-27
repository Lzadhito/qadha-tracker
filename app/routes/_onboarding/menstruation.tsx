import { createSignal, For } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { Step } from "~/components/onboarding/Step"
import { Field, Input } from "~/components/ui/field"
import { t } from "~/lib/i18n"
import { saveAnswers } from "~/lib/onboarding"

// Text with one emphasised part, written as "a <1>b</1> c" in the translations.
function Emphasised(props: { text: string }) {
  const parts = () => props.text.split(/<\/?1>/)
  return (
    <p>
      {parts()[0]}
      <strong>{parts()[1]}</strong>
      {parts()[2]}
    </p>
  )
}

const FIELDS = [
  { key: "avgCycleDays", label: "onboarding.menstruation.avgCycle", min: 1, max: 60 },
  { key: "avgPeriodDays", label: "onboarding.menstruation.avgPeriod", min: 1, max: 15 },
  { key: "avgPeriodInRamadan", label: "onboarding.menstruation.avgPeriodRamadan", min: 0, max: 15 },
] as const

export default function Menstruation() {
  const navigate = useNavigate()
  const [days, setDays] = createSignal({ avgCycleDays: "28", avgPeriodDays: "6", avgPeriodInRamadan: "6" })

  const next = () => {
    const { avgCycleDays, avgPeriodDays, avgPeriodInRamadan } = days()
    saveAnswers({
      avgCycleDays: Number(avgCycleDays),
      avgPeriodDays: Number(avgPeriodDays),
      avgPeriodInRamadan: Number(avgPeriodInRamadan),
    })
    navigate("/onboarding/review")
  }

  return (
    <Step
      title={t("onboarding.menstruation.title")}
      subtitle={t("onboarding.menstruation.subtitle")}
      back="/onboarding/fasting"
      onNext={next}
    >
      <div class="space-y-2 rounded-xl bg-muted p-5 text-sm">
        <Emphasised text={t("onboarding.menstruation.note1")} />
        <Emphasised text={t("onboarding.menstruation.note2")} />
      </div>
      <For each={FIELDS}>
        {(field) => (
          <Field label={t(field.label)}>
            {(id) => (
              <Input
                id={id}
                type="number"
                min={field.min}
                max={field.max}
                value={days()[field.key]}
                onInput={(e) => setDays({ ...days(), [field.key]: e.currentTarget.value })}
              />
            )}
          </Field>
        )}
      </For>
    </Step>
  )
}
