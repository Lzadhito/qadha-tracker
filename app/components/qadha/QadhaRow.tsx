import { createSignal, onSettled, Show } from "solid-js"
import { Check } from "@lucide/solid"
import { focusRing } from "~/components/habits/parts"
import { HabitName } from "~/components/habits/views"
import { formatDaysLeft } from "~/lib/format"
import { hasQadha } from "~/lib/guards"
import { isDone, type Habit } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { useFastingRemaining, usePrayerRemaining, useTodayPrayerLog } from "~/lib/queries/use-remaining"
import { cn } from "~/lib/utils"
import { Arch } from "./Arch"

// The qadha habit among the others. It says how much is left, and the whole card opens the qadha
// page, where logging ticks it. Without `onOpen` it is the preview: nothing to tap.
export function QadhaRow(props: { habit: Habit; value: number; onOpen?: () => void }) {
  const prayers = usePrayerRemaining()
  const fasting = useFastingRemaining()
  const today = useTodayPrayerLog()
  // Unknown while offline without an earlier answer: says nothing about it
  const [setUp, setSetUp] = createSignal<boolean>()
  onSettled(() => {
    Promise.resolve(hasQadha()).then((ready) => void setSetUp(ready), () => {})
  })

  const done = () => isDone(props.habit, props.value)
  const left = () => {
    if (setUp() === false) return t("qadhaHabit.notSetUp")
    const rows = prayers()
    if (!rows || !setUp()) return undefined
    const days = formatDaysLeft(Math.ceil(rows.reduce((sum, r) => sum + r.displayRemaining, 0) / 5), t)
    if (days) return t("log.left", { duration: days })
    const fasts = fasting()?.displayRemaining
    return fasts === undefined ? undefined : fasts > 0 ? t("qadhaHabit.fastsLeft", { count: fasts }) : t("qadhaHabit.paidOff")
  }

  return (
    <div class="relative flex min-h-14 items-center gap-3">
      <span class={cn("grid size-10 shrink-0 place-items-center rounded-xl", done() ? "bg-primary text-white" : "bg-white text-secondary-foreground")}>
        <Show when={done()} fallback={<Arch class="size-[22px]" />}>
          <Check class="size-[22px] motion-safe:animate-in motion-safe:zoom-in-50" stroke-width={3} aria-hidden="true" />
        </Show>
      </span>
      <div class="min-w-0 flex-1">
        <HabitName name={props.habit.name} onOpen={props.onOpen} class="relative z-10 w-fit" />
        <p class="min-h-5 text-sm text-muted-foreground">
          {today().length > 0 ? t("log.doneToday", { count: today().length }) : left()}
        </p>
      </div>
      <Show when={props.onOpen}>
        <a
          href="/log"
          aria-label={`${props.habit.name}: ${setUp() === false ? t("qadhaHabit.setUp") : done() ? t("qadhaHabit.logMore") : t("qadhaHabit.log")}`}
          class={cn(
            "shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold after:absolute after:inset-0 after:rounded-[14px]",
            done() ? "text-secondary-foreground" : "bg-secondary text-secondary-foreground shadow-[0_3px_0_var(--soft-edge)]",
            focusRing
          )}
        >
          {setUp() === false ? t("qadhaHabit.setUp") : done() ? t("qadhaHabit.logMore") : t("qadhaHabit.log")}
        </a>
      </Show>
    </div>
  )
}
