import { createSignal, For } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { Step } from "~/components/onboarding/Step"
import { Field, Input, Radio } from "~/components/ui/field"
import { t } from "~/lib/i18n"
import { currentYear, startAnswers } from "~/lib/onboarding"

export default function Basics() {
  const navigate = useNavigate()
  const [birthYear, setBirthYear] = createSignal(String(currentYear() - 25))
  const [gender, setGender] = createSignal<"male" | "female">("male")

  const next = () => {
    startAnswers({ birthYear: Number(birthYear()), gender: gender() })
    navigate("/onboarding/baligh")
  }

  return (
    <Step
      title={t("onboarding.basics.title")}
      subtitle={t("onboarding.basics.subtitle")}
      back="/onboarding/why"
      onNext={next}
    >
      <Field label={t("onboarding.basics.birthYear")}>
        {(id) => (
          <Input
            id={id}
            type="number"
            min="1940"
            max={currentYear()}
            value={birthYear()}
            onInput={(e) => setBirthYear(e.currentTarget.value)}
          />
        )}
      </Field>
      <fieldset>
        <legend class="mb-1 text-sm font-medium">{t("onboarding.basics.gender")}</legend>
        <For each={["male", "female"] as const}>
          {(value) => (
            <Radio
              name="gender"
              label={t(`onboarding.basics.${value}`)}
              checked={gender() === value}
              onSelect={() => setGender(value)}
            />
          )}
        </For>
      </fieldset>
    </Step>
  )
}
