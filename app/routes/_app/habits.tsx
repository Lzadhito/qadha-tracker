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
  type HabitGroup,
  type HabitKind,
  type HabitStore,
} from "~/lib/habits"
import { locale, t } from "~/lib/i18n"
import { createGroup, joinGroup, startHabitSync } from "~/lib/habit-sync"
import { readStoredSession } from "~/lib/supabase"
import { toast } from "solid-sonner"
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

function HabitCard(props: { habit: Habit; store: HabitStore; today: string; me?: string }) {
  const mine = () => (props.habit.ownerId ?? props.me) === props.me
  const group = () => props.store.groups?.find((g) => g.id === props.habit.groupId)
  return (
    <Card class="space-y-3 p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t(`habits.kind.${props.habit.kind}`)}
            <Show when={group()}>{(g) => <span> · {g().name}</span>}</Show>
          </p>
          <h2 class="text-lg font-bold break-words">{props.habit.name}</h2>
          <Show when={props.habit.kind === "tasks"}>
            <p class="text-sm text-muted-foreground">
              {(props.habit.weekdays ?? []).map((day) => weekdayNames()[day]).join(", ")}
            </p>
          </Show>
        </div>
        <Show when={mine()}>
          <button
            type="button"
            aria-label={t("habits.remove")}
            onClick={() => removeHabit(props.habit.id)}
            class="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Trash2 class="size-5" />
          </button>
        </Show>
      </div>
      <Progress habit={props.habit} store={props.store} today={props.today} />
      <Show when={props.habit.kind === "quit" && mine()}>
        <Button variant="outline" onClick={() => restartQuit(props.habit.id, props.today)}>
          <RotateCcw />
          {t("habits.slip")}
        </Button>
      </Show>
    </Card>
  )
}

function NewHabit(props: { onDone: () => void; groups: HabitGroup[] }) {
  const [kind, setKind] = createSignal<HabitKind | undefined>()
  const [name, setName] = createSignal("")
  const [target, setTarget] = createSignal("1")
  const [days, setDays] = createSignal<number[]>([])
  const [groupId, setGroupId] = createSignal("")

  const canSave = () => name().trim().length > 0 && (kind() !== "tasks" || days().length > 0)

  const save = () => {
    const k = kind()
    if (!k || !canSave()) return
    addHabit({
      name: name(),
      kind: k,
      target: Number(target()) || 1,
      weekdays: days(),
      groupId: groupId() || undefined,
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
            <Show when={props.groups.length > 0}>
              <Field label={t("habits.shareWith")}>
                {(id) => (
                  <select
                    id={id}
                    value={groupId()}
                    onChange={(e) => setGroupId(e.currentTarget.value)}
                    class="h-11 w-full rounded-lg border border-soft-edge bg-background px-3"
                  >
                    <option value="">{t("habits.onlyMe")}</option>
                    <For each={props.groups}>{(g) => <option value={g.id}>{g.name}</option>}</For>
                  </select>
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

function Groups(props: { groups: HabitGroup[] }) {
  const [name, setName] = createSignal("")
  const [code, setCode] = createSignal("")
  const [busy, setBusy] = createSignal(false)

  const run = async (action: () => Promise<void>, done: () => void) => {
    setBusy(true)
    try {
      await action()
      done()
    } catch {
      toast.error(t("habits.groupFailed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card class="space-y-4 p-4">
      <h2 class="text-lg font-bold">{t("habits.groups")}</h2>
      <Show when={props.groups.length > 0} fallback={<p class="text-sm text-muted-foreground">{t("habits.noGroups")}</p>}>
        <ul class="space-y-2">
          <For each={props.groups}>
            {(g) => (
              <li class="flex items-center justify-between gap-3">
                <span class="font-semibold">{g.name}</span>
                <span class="font-mono text-sm tracking-wider">{g.inviteCode}</span>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <form
        class="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name().trim()) return
          void run(() => createGroup(name()), () => setName(""))
        }}
      >
        <Input aria-label={t("habits.groupName")} placeholder={t("habits.groupName")} value={name()} onInput={(e) => setName(e.currentTarget.value)} />
        <Button type="submit" variant="outline" disabled={busy() || !name().trim()}>
          {t("habits.createGroup")}
        </Button>
      </form>
      <form
        class="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!code().trim()) return
          void run(() => joinGroup(code()), () => setCode(""))
        }}
      >
        <Input aria-label={t("habits.inviteCode")} placeholder={t("habits.inviteCode")} value={code()} onInput={(e) => setCode(e.currentTarget.value)} />
        <Button type="submit" variant="outline" disabled={busy() || !code().trim()}>
          {t("habits.joinGroup")}
        </Button>
      </form>
    </Card>
  )
}

export default function Habits() {
  const store = useHabitStore()
  const [adding, setAdding] = createSignal(false)
  // The app can stay open past midnight.
  const [today, setToday] = createSignal(wibDateKey())
  const me = readStoredSession()?.user.id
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
          <For each={store().habits}>{(habit) => <HabitCard habit={habit} store={store()} today={today()} me={me} />}</For>
        </div>
      </Show>

      <Show when={adding()} fallback={<Button class="w-full" onClick={() => setAdding(true)}><Plus />{t("habits.add")}</Button>}>
        <NewHabit onDone={() => setAdding(false)} groups={store().groups ?? []} />
      </Show>

      <Groups groups={store().groups ?? []} />
    </Page>
  )
}
