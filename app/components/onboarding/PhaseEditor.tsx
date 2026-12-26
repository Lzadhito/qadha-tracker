import { createStore, For, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { Button } from "~/components/ui/button"
import { Field, Input, Select } from "~/components/ui/field"
import { t } from "~/lib/i18n"
import { currentYear } from "~/lib/onboarding"

export type PrayerPattern = "consistent" | "completely_missed"
export type FastingPattern = "all_fasted" | "few_missed" | "half" | "few_fasted" | "none_fasted" | "custom"

const PRAYER_PATTERN_PCT: Record<PrayerPattern, number> = {
  consistent: 0,
  completely_missed: 100,
}

const FASTING_PRESET_DAYS: Record<FastingPattern, number> = {
  all_fasted: 0,
  few_missed: 5,
  half: 15,
  few_fasted: 25,
  none_fasted: 30,
  custom: 0,
}

interface Phase {
  id: string
  startYear: number
  endYear: number
}

export interface PrayerPhaseData extends Phase {
  pattern: PrayerPattern
  missedPct: number
}

export interface FastingPhaseData extends Phase {
  pattern: FastingPattern
  daysMissedPerRamadan: number
}

const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[]

// Periods of life, each continuing from the end of the one before.
export function createPhases<P extends Phase>(startYear: number, rest: Omit<P, keyof Phase>) {
  const create = (start: number) =>
    ({ id: crypto.randomUUID(), startYear: start, endYear: currentYear(), ...rest }) as P
  const [phases, setPhases] = createStore<P[]>([create(startYear)])

  return {
    phases,
    add: () => setPhases((draft) => void draft.push(create(draft.at(-1)?.endYear ?? startYear))),
    remove: (id: string) => setPhases((draft) => draft.filter((p) => p.id !== id)),
    update: (id: string, changes: Partial<P>) =>
      setPhases((draft) => {
        const phase = draft.find((p) => p.id === id)
        if (phase) Object.assign(phase, changes)
      }),
  }
}

type Phases<P extends Phase> = ReturnType<typeof createPhases<P>>

function PhaseList<P extends Phase>(props: {
  source: Phases<P>
  addLabel: string
  // The pattern fields, which differ between prayers and fasts.
  children: (phase: P) => JSX.Element
}) {
  const setYear = (phase: P, key: "startYear" | "endYear", value: string) =>
    props.source.update(phase.id, { [key]: Number(value) } as Partial<P>)

  return (
    <>
      <For each={props.source.phases}>
        {(phase, i) => (
          <fieldset class="space-y-4 rounded-xl border border-border p-4">
            <legend class="sr-only">{t("phase.phaseN", { n: i() + 1 })}</legend>
            <div class="flex min-h-9 items-center justify-between">
              <span aria-hidden="true" class="font-bold">
                {t("phase.phaseN", { n: i() + 1 })}
              </span>
              <Show when={props.source.phases.length > 1}>
                <Button variant="ghost" class="text-destructive" onClick={() => props.source.remove(phase.id)}>
                  {t("common.remove")}
                </Button>
              </Show>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <Field label={t("phase.startYear")}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min={1940}
                    max={phase.endYear}
                    value={phase.startYear}
                    onInput={(e) => setYear(phase, "startYear", e.currentTarget.value)}
                  />
                )}
              </Field>
              <Field label={t("phase.endYear")}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min={phase.startYear}
                    max={currentYear()}
                    value={phase.endYear}
                    onInput={(e) => setYear(phase, "endYear", e.currentTarget.value)}
                  />
                )}
              </Field>
            </div>
            {props.children(phase)}
          </fieldset>
        )}
      </For>
      <Button variant="secondary" class="w-full" onClick={() => props.source.add()}>
        {props.addLabel}
      </Button>
    </>
  )
}

export function PrayerPhases(props: { source: Phases<PrayerPhaseData> }) {
  return (
    <PhaseList source={props.source} addLabel={t("onboarding.prayers.addPhase")}>
      {(phase) => (
        <Field label={t("phase.pattern")}>
          {(id) => (
            <Select
              id={id}
              value={phase.pattern}
              options={keysOf(PRAYER_PATTERN_PCT).map((k) => ({ value: k, label: t(`phase.prayer.${k}`) }))}
              onChange={(pattern) =>
                props.source.update(phase.id, { pattern, missedPct: PRAYER_PATTERN_PCT[pattern] })
              }
            />
          )}
        </Field>
      )}
    </PhaseList>
  )
}

export function FastingPhases(props: { source: Phases<FastingPhaseData> }) {
  return (
    <PhaseList source={props.source} addLabel={t("onboarding.fasting.addPhase")}>
      {(phase) => (
        <>
          <Field label={t("phase.pattern")}>
            {(id) => (
              <Select
                id={id}
                value={phase.pattern}
                options={keysOf(FASTING_PRESET_DAYS).map((k) => ({ value: k, label: t(`phase.fasting.${k}`) }))}
                onChange={(pattern) =>
                  props.source.update(phase.id, { pattern, daysMissedPerRamadan: FASTING_PRESET_DAYS[pattern] })
                }
              />
            )}
          </Field>
          <Show when={phase.pattern === "custom"}>
            <Field label={t("phase.daysMissed")}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={0}
                  max={30}
                  value={phase.daysMissedPerRamadan}
                  onInput={(e) =>
                    props.source.update(phase.id, {
                      daysMissedPerRamadan: Math.min(30, Math.max(0, Number(e.currentTarget.value))),
                    })
                  }
                />
              )}
            </Field>
          </Show>
        </>
      )}
    </PhaseList>
  )
}
