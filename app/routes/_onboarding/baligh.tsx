import { createSignal, Show } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { Step } from "~/components/onboarding/Step"
import { Field, Input, Radio } from "~/components/ui/field"
import { t } from "~/lib/i18n"
import { birthYearOf, currentYear, getAnswers, saveAnswers } from "~/lib/onboarding"

type Branch = "remember" | "estimate" | "unknown"

export default function Baligh() {
  const navigate = useNavigate()
  const answers = getAnswers()
  const birthYear = birthYearOf(answers)
  const female = answers.gender === "female"

  const [branch, setBranch] = createSignal<Branch>("remember")
  const [balighAge, setBalighAge] = createSignal("15")
  const [balighYear, setBalighYear] = createSignal(String(birthYear + 15))
  const [firstPeriodAge, setFirstPeriodAge] = createSignal("")

  const estimatedAge = () =>
    female && firstPeriodAge() ? Number(firstPeriodAge()) : Math.max(0, Number(balighYear()) - birthYear)

  const age = () => {
    if (branch() === "remember") return Number(balighAge())
    return branch() === "estimate" ? estimatedAge() : 15
  }

  const next = () => {
    saveAnswers({ balighAge: age(), balighCertain: branch() === "remember" })
    navigate("/onboarding/prayers")
  }

  return (
    <Step
      title={t("onboarding.baligh.title")}
      subtitle={t("onboarding.baligh.subtitle")}
      back="/onboarding/basics"
      onNext={next}
    >
      <fieldset class="space-y-1">
        <legend class="sr-only">{t("onboarding.baligh.title")}</legend>

        <Radio
          name="baligh"
          label={t("onboarding.baligh.remember")}
          checked={branch() === "remember"}
          onSelect={() => setBranch("remember")}
        />
        <Show when={branch() === "remember"}>
          <div class="ml-8 pb-3">
            <Field label={t("onboarding.baligh.ageAtBaligh")}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={7}
                  max={25}
                  value={balighAge()}
                  onInput={(e) => setBalighAge(e.currentTarget.value)}
                  class="w-28"
                />
              )}
            </Field>
          </div>
        </Show>

        <Radio
          name="baligh"
          label={t("onboarding.baligh.estimate")}
          checked={branch() === "estimate"}
          onSelect={() => setBranch("estimate")}
        />
        <Show when={branch() === "estimate"}>
          <div class="ml-8 space-y-3 pb-3">
            <Field label={t("onboarding.baligh.yearBecame")}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={birthYear + 7}
                  max={currentYear()}
                  value={balighYear()}
                  onInput={(e) => setBalighYear(e.currentTarget.value)}
                  class="w-28"
                />
              )}
            </Field>
            <Show when={female}>
              <Field label={t("onboarding.baligh.firstPeriodAge")}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min={7}
                    max={20}
                    placeholder={t("onboarding.baligh.firstPeriodPlaceholder")}
                    value={firstPeriodAge()}
                    onInput={(e) => setFirstPeriodAge(e.currentTarget.value)}
                    class="w-28"
                  />
                )}
              </Field>
            </Show>
            <p class="text-sm">
              {t("onboarding.baligh.estimatedAgeLabel")} <strong>{estimatedAge()}</strong>
            </p>
          </div>
        </Show>

        <Radio
          name="baligh"
          label={t("onboarding.baligh.unknown")}
          checked={branch() === "unknown"}
          onSelect={() => setBranch("unknown")}
        />
        <Show when={branch() === "unknown"}>
          <p class="ml-8 text-sm text-muted-foreground">{t("onboarding.baligh.unknownNote")}</p>
        </Show>
      </fieldset>
    </Step>
  )
}
