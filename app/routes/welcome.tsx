import { createSignal, For, onSettled } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { Check } from "@lucide/solid"
import { suggestedHabit } from "~/components/habits/HabitForm"
import { focusRing, Screen } from "~/components/habits/parts"
import { Button } from "~/components/ui/button"
import { markStarted } from "~/lib/guards"
import { startHabitSync } from "~/lib/habit-sync"
import { addHabit } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

const SUGGESTED = ["prayer", "quran", "dhikr", "book", "sport", "water", "fast", "smoke"]

// The first screen of a new account: pick the first habits.
export default function Welcome() {
  const navigate = useNavigate()
  const [picked, setPicked] = createSignal<string[]>([])
  // Claims this phone's habit store for the account before anything is added to it.
  onSettled(() => startHabitSync())

  const toggle = (key: string) =>
    setPicked((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]))

  const leave = (to: string) => {
    markStarted()
    navigate(to, { replace: true })
  }

  const start = () => {
    for (const key of SUGGESTED.filter((k) => picked().includes(k))) {
      const { color: _, ...habit } = suggestedHabit(key)
      addHabit(habit)
    }
    leave("/habits")
  }

  return (
    <main>
      <Screen
        action={
          <Button disabled={picked().length === 0} onClick={start}>
            {t("welcome.start")}
          </Button>
        }
      >
        <header class="bg-secondary px-5 pt-10 pb-6">
          <h1 class="text-3xl font-bold tracking-tight text-balance">{t("welcome.title")}</h1>
          <p class="mt-1">{t("welcome.subtitle")}</p>
        </header>
        <div class="space-y-4 px-5 pt-5">
          <div class="grid grid-cols-2 gap-2.5">
            <For each={SUGGESTED}>
              {(key) => {
                const habit = suggestedHabit(key)
                const on = () => picked().includes(key)
                return (
                  <button
                    type="button"
                    aria-pressed={on() ? "true" : "false"}
                    onClick={() => toggle(key)}
                    style={{ background: habit.color }}
                    class={cn(
                      "flex min-h-16 cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 px-3 text-left font-semibold",
                      on() ? "border-primary" : "border-transparent",
                      focusRing
                    )}
                  >
                    {habit.name}
                    <span class={cn("grid size-6 shrink-0 place-items-center rounded-lg", on() ? "bg-primary text-white" : "bg-white")}>
                      <Check class={cn("size-4", !on() && "invisible")} stroke-width={3} />
                    </span>
                  </button>
                )
              }}
            </For>
          </div>
          <div class="flex gap-2.5">
            <Button variant="outline" onClick={() => leave("/habits/new")}>
              {t("welcome.own")}
            </Button>
            <Button variant="ghost" onClick={() => leave("/habits")}>
              {t("welcome.skip")}
            </Button>
          </div>
          <p class="text-sm text-muted-foreground">{t("welcome.qadha")}</p>
        </div>
      </Screen>
    </main>
  )
}
