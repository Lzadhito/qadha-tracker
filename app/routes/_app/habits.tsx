import { createSignal, For, onSettled, Show } from "solid-js"
import { Check, Minus, Plus, RotateCcw, Trash2 } from "@lucide/solid"
import { Page } from "~/components/screens"
import { Button } from "~/components/ui/button"
import { Field, Input } from "~/components/ui/field"
import { Card } from "~/components/ui/surface"
import {
  HABIT_KINDS,
  addHabit,
  cleanDays,
  isDone,
  isDue,
  removeHabit,
  restartQuit,
  setValue,
  streakOf,
  useHabitStore,
  valueOn,
  type Habit,
  type HabitKind,
  type HabitStore,
} from "~/lib/habits"
import { locale, t } from "~/lib/i18n"
import { startHabitSync } from "~/lib/habit-sync"
import { wibDateKey } from "~/lib/wib"
import { cn } from "~/lib/utils"

// Sunday first, matching Date.getUTCDay(). Names follow the app's language.
const weekdayNames = () => {
  const formatter = new Intl.DateTimeFormat(locale() === "id" ? "id-ID" : "en-US", {
    weekday: "long",
    timeZone: "Asia/Jakarta",
  })
  // 2026-12-27 is a Sunday
  return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(Date.UTC(2026, 11, 27 + i, 5))))
}

const examples = (kind: HabitKind) => t(`habits.examples.${kind}`).split("|")

function Progress(props: { habit: Habit; store: HabitStore; today: string }) {
  const value = () => valueOn(props.store, props.today, props.habit.id)
  const done = () => isDone(props.habit, value())

  return (
    <Show when={props.habit.kind !== "quit"} fallback={<p class="text-sm text-muted-foreground">{t("habits.clean", { count: cleanDays(props.habit, props.today) })}</p>}>
      <Show when={isDue(props.habit, props.today)} fallback={<p class="text-sm text-muted-foreground">{t("habits.notToday")}</p>}>
        <Show
          when={props.habit.kind === "count"}
          fallback={
            <Button
              variant={done() ? "secondary" : "default"}
              aria-pressed={done() ? "true" : "false"}
              onClick={() => setValue(props.today, props.habit.id, done() ? 0 : 1)}
            >
              <Check />
              {done() ? t("habits.doneToday") : t("habits.markDone")}
            </Button>
          }
        >
          <div class="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label={t("habits.less")} onClick={() => setValue(props.today, props.habit.id, value() - 1)}>
              <Minus />
            </Button>
            <p class="min-w-24 text-center font-semibold tabular-nums">
              {t("habits.countSum", { value: value(), target: props.habit.target ?? 1 })}
            </p>
            <Button variant="outline" size="icon" aria-label={t("habits.more")} onClick={() => setValue(props.today, props.habit.id, value() + 1)}>
              <Plus />
            </Button>
          </div>
        </Show>
      </Show>
      <p class="mt-2 text-sm text-muted-foreground">{t("habits.streak", { count: streakOf(props.store, props.habit, props.today) })}</p>
    </Show>
  )
}

function HabitCard(props: { habit: Habit; store: HabitStore; today: string }) {
  return (
    <Card class="space-y-3 p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t(`habits.kind.${props.habit.kind}`)}</p>
          <h2 class="text-lg font-bold break-words">{props.habit.name}</h2>
          <Show when={props.habit.kind === "tasks"}>
            <p class="text-sm text-muted-foreground">
              {(props.habit.weekdays ?? []).map((day) => weekdayNames()[day]).join(", ")}
            </p>
          </Show>
        </div>
        <button
          type="button"
          aria-label={t("habits.remove")}
          onClick={() => removeHabit(props.habit.id)}
          class="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Trash2 class="size-5" />
        </button>
      </div>
      <Progress habit={props.habit} store={props.store} today={props.today} />
      <Show when={props.habit.kind === "quit"}>
        <Button variant="outline" onClick={() => restartQuit(props.habit.id, props.today)}>
          <RotateCcw />
          {t("habits.slip")}
        </Button>
      </Show>
    </Card>
  )
}

function NewHabit(props: { onDone: () => void }) {
  const [kind, setKind] = createSignal<HabitKind | undefined>()
  const [name, setName] = createSignal("")
  const [target, setTarget] = createSignal("1")
  const [days, setDays] = createSignal<number[]>([])

  const canSave = () => name().trim().length > 0 && (kind() !== "tasks" || days().length > 0)

  const save = () => {
    const k = kind()
    if (!k || !canSave()) return
    addHabit({
      name: name(),
      kind: k,
      target: Number(target()) || 1,
      weekdays: days(),
    })
    props.onDone()
  }

  const toggleDay = (day: number) =>
    setDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day]))

  return (
    <Card class="space-y-5 p-4">
      <Show
        when={kind()}
        fallback={
          <>
            <h2 class="text-lg font-bold">{t("habits.pickKind")}</h2>
            <div class="grid gap-2">
              <For each={HABIT_KINDS}>
                {(k) => (
                  <button
                    type="button"
                    onClick={() => setKind(k)}
                    class="space-y-1 rounded-lg border border-border p-3 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span class="block font-semibold">{t(`habits.kind.${k}`)}</span>
                    <span class="block text-sm text-muted-foreground">{t(`habits.kindHint.${k}`)}</span>
                    <span class="block text-sm">{examples(k).join(" · ")}</span>
                  </button>
                )}
              </For>
            </div>
          </>
        }
      >
        {(current) => (
          <form
            class="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <p class="text-sm font-semibold">{t(`habits.kind.${current()}`)}</p>
            <div class="flex flex-wrap gap-2">
              <For each={examples(current())}>
                {(example) => (
                  <button
                    type="button"
                    onClick={() => setName(example)}
                    class="rounded-full border border-soft-edge px-3 py-1 text-sm hover:bg-accent"
                  >
                    {example}
                  </button>
                )}
              </For>
            </div>
            <Field label={t("habits.name")}>
              {(id) => <Input id={id} value={name()} onInput={(e) => setName(e.currentTarget.value)} />}
            </Field>
            <Show when={current() === "count"}>
              <Field label={t("habits.target")}>
                {(id) => (
                  <Input id={id} type="number" min="1" inputmode="numeric" value={target()} onInput={(e) => setTarget(e.currentTarget.value)} />
                )}
              </Field>
            </Show>
            <Show when={current() === "tasks"}>
              <fieldset class="space-y-2">
                <legend class="mb-2 text-sm font-semibold">{t("habits.days")}</legend>
                <div class="grid grid-cols-2 gap-2">
                  <For each={weekdayNames()}>
                    {(label, index) => (
                      <label class={cn("flex min-h-11 items-center gap-2 rounded-lg border border-border px-3", days().includes(index()) && "bg-secondary")}>
                        <input type="checkbox" checked={days().includes(index())} onChange={() => toggleDay(index())} class="size-4" />
                        {label}
                      </label>
                    )}
                  </For>
                </div>
              </fieldset>
            </Show>
            <div class="flex gap-2">
              <Button variant="outline" onClick={() => setKind(undefined)}>
                {t("common.back")}
              </Button>
              <Button type="submit" disabled={!canSave()}>
                {t("habits.save")}
              </Button>
            </div>
          </form>
        )}
      </Show>
    </Card>
  )
}

export default function Habits() {
  const store = useHabitStore()
  const [adding, setAdding] = createSignal(false)
  // The app can stay open past midnight.
  const [today, setToday] = createSignal(wibDateKey())
  onSettled(() => {
    const refresh = () => setToday(wibDateKey())
    document.addEventListener("visibilitychange", refresh)
    const stopSync = startHabitSync()
    return () => {
      document.removeEventListener("visibilitychange", refresh)
      stopSync()
    }
  })

  return (
    <Page title={t("habits.title")}>
      <p class="text-[15px]">{new Intl.DateTimeFormat(locale() === "id" ? "id-ID" : "en-US", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(new Date())}</p>

      <Show when={store().habits.length > 0} fallback={<p class="text-muted-foreground">{t("habits.empty")}</p>}>
        <div class="space-y-3">
          <For each={store().habits}>{(habit) => <HabitCard habit={habit} store={store()} today={today()} />}</For>
        </div>
      </Show>

      <Show when={adding()} fallback={<Button class="w-full" onClick={() => setAdding(true)}><Plus />{t("habits.add")}</Button>}>
        <NewHabit onDone={() => setAdding(false)} />
      </Show>
    </Page>
  )
}
