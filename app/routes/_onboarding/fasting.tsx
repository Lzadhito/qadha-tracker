import { createMemo, Show, snapshot } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { createPhases, FastingPhases, type FastingPhaseData } from "~/components/onboarding/PhaseEditor"
import { Step, Total } from "~/components/onboarding/Step"
import { fastingBaselineForPhase } from "~/lib/calculations"
import { t } from "~/lib/i18n"
import { balighYearOf, getAnswers, saveAnswers } from "~/lib/onboarding"

export default function Fasting() {
  const navigate = useNavigate()
  const answers = getAnswers()
  const profile = { gender: answers.gender ?? "male", avgPeriodInRamadan: answers.avgPeriodInRamadan }

  const source = createPhases<FastingPhaseData>(balighYearOf(answers), {
    pattern: "none_fasted",
    daysMissedPerRamadan: 30,
  })
  const total = createMemo(() => source.phases.reduce((sum, p) => sum + fastingBaselineForPhase(p, profile), 0))

  const next = () => {
    saveAnswers({ fastingPhases: snapshot(source.phases) })
    navigate(answers.gender === "female" ? "/onboarding/menstruation" : "/onboarding/review")
  }

  return (
    <Step
      title={t("onboarding.fasting.title")}
      subtitle={t("onboarding.fasting.subtitle")}
      back="/onboarding/prayers"
      onNext={next}
    >
      <FastingPhases source={source} />
      <Show when={total() > 0}>
        <Total
          label={t("onboarding.fasting.estimatedTotal")}
          value={total()}
          note={t("onboarding.fasting.daysToMakeUp")}
        />
      </Show>
    </Step>
  )
}
