import { createSignal, For, onSettled, Show } from "solid-js"
import { ChevronRight, Plus, Users } from "@lucide/solid"
import { toast } from "solid-sonner"
import { Sunrise } from "~/components/habits/art"
import { Avatar, focusRing, peopleOf, tintAt, TINTS } from "~/components/habits/parts"
import { HabitSheet, ReflectSheet, TogetherSheet } from "~/components/habits/sheets"
import { CheckRow, ChoreRow, CountCard, HabitName, ItemTiles } from "~/components/habits/views"
import { Button, buttonVariants } from "~/components/ui/button"
import { startHabitSync } from "~/lib/habit-sync"
import {
  addDays,
  asksReflection,
  cleanDays,
  countsOn,
  dayProgress,
  earnedNote,
  isDone,
  isDue,
  restartQuit,
  setValue,
  updateHabit,
  useHabitStore,
  valueOn,
  weekdayOf,
  type Habit,
  type HabitStore,
} from "~/lib/habits"
import { t } from "~/lib/i18n"
import { readStoredSession } from "~/lib/supabase"
import { cn } from "~/lib/utils"
import { weekdayName } from "~/lib/weekdays"
import { wibDateKey } from "~/lib/wib"

function startAgain(habit: Habit, today: string) {
  const before = habit.since
  restartQuit(habit.id, today)
  toast(t("habits.startedAgain"), {
    action: { label: t("common.undo"), onClick: () => restartQuit(habit.id, before) },
  })
}

// The sky at the top: the first "free from" habit's days, or else how much of today is done.
function Hero(props: { quit?: Habit; mine: boolean; store: HabitStore; today: string; onOpen: (habit: Habit) => void }) {
  const due = () => props.store.habits.filter((h) => h.kind !== "quit" && countsOn(props.store, h, props.today))
  const done = () => due().filter((h) => isDone(h, valueOn(props.store, props.today, h.id)))
  return (
    <header class="relative h-[206px] overflow-hidden">
      <Sunrise />
      <h1 class="sr-only">{t("habits.title")}</h1>
      <div class="relative px-5 pt-4.5">
        <Show
          when={props.quit}
          fallback={
            <Show
              when={props.store.habits.length > 0}
              fallback={
                <>
                  <p class="max-w-64 text-[34px] leading-none font-bold tracking-tight">{t("habits.empty")}</p>
                  <p class="mt-2 font-semibold">{t("habits.emptyHint")}</p>
                </>
              }
            >
              <p class="text-lg font-bold">{t("habits.title")}</p>
              <Show when={due().length > 0} fallback={<p class="mt-2 max-w-48 text-2xl leading-tight font-bold">{t("habits.nothingToday")}</p>}>
                <p class="text-[72px] leading-[0.95] font-bold tracking-[-0.04em] tabular-nums">
                  {done().length}
                  <span class="text-[34px] tracking-normal">/{due().length}</span>
                </p>
                <p class="font-semibold">{t("habits.todayDone")}</p>
              </Show>
            </Show>
          }
        >
          {(quit) => (
            <>
              <HabitName name={quit().name} onOpen={() => props.onOpen(quit())} class="max-w-56" />
              <p class="text-[72px] leading-[0.95] font-bold tracking-[-0.04em] tabular-nums">{cleanDays(quit(), props.today)}</p>
              <p class="font-semibold">{t("habits.inARow")}</p>
            </>
          )}
        </Show>
      </div>
      <Show when={props.mine && props.quit}>
        {(quit) => (
          <Button
            variant="secondary"
            class="absolute right-5 bottom-4 bg-white [--edge:var(--primary-edge)]"
            onClick={() => startAgain(quit(), props.today)}
          >
            {t("habits.startAgain")}
          </Button>
        )}
      </Show>
    </header>
  )
}

const DOTS = [0, 1, 2, 3]

// The last seven days, today at the end.
function Week(props: { store: HabitStore; today: string }) {
  return (
    <ol class="grid grid-cols-7 gap-1 px-4 pt-3.5">
      <For each={[-6, -5, -4, -3, -2, -1, 0].map((offset) => addDays(props.today, offset))}>
        {(day) => {
          const progress = () => dayProgress(props.store, day)
          // Full only when all of it is done; anything done shows at least one dot.
          const filled = () => {
            const p = progress() ?? 0
            return p > 0 ? Math.max(1, Math.floor(p * DOTS.length + 1e-9)) : 0
          }
          const name = () => `${weekdayName(weekdayOf(day))} ${Number(day.slice(8))}`
          return (
            <li class={cn("rounded-[14px] pt-1.5 pb-2 text-center", day === props.today && "bg-secondary")}>
              <span class="sr-only">
                {progress() === undefined
                  ? t("habits.dayNothing", { day: name() })
                  : t("habits.dayProgress", { day: name(), percent: Math.round(progress()! * 100) })}
              </span>
              <span aria-hidden="true">
                <span class="block text-[13px] leading-5 text-muted-foreground">{weekdayName(weekdayOf(day), "short")}</span>
                <b class="block text-[17px] leading-5">{Number(day.slice(8))}</b>
                <span class="mt-1.5 flex h-1.5 justify-center gap-0.5">
                  <Show when={progress() !== undefined}>
                    <For each={DOTS}>
                      {(dot) => <i class={cn("size-1.5 rounded-full transition-colors", dot < filled() ? "bg-[#4DB872]" : "bg-[#C9DCCF]")} />}
                    </For>
                  </Show>
                </span>
              </span>
            </li>
          )
        }}
      </For>
    </ol>
  )
}

export default function Habits() {
  const store = useHabitStore()
  // The app can stay open past midnight.
  const [today, setToday] = createSignal(wibDateKey())
  const [openId, setOpenId] = createSignal<string | undefined>()
  const [reflectId, setReflectId] = createSignal<string | undefined>()
  const [together, setTogether] = createSignal(false)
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

  const isMine = (habit: Habit) => (habit.ownerId ?? me) === me
  const value = (habit: Habit) => valueOn(store(), today(), habit.id)
  const change = (habit: Habit) => (next: number) => {
    const asks = asksReflection(store(), habit, today(), next)
    setValue(today(), habit.id, next)
    if (asks) setReflectId(habit.id)
  }
  const open = (habit: Habit) => setOpenId(habit.id)

  const quits = () => store().habits.filter((h) => h.kind === "quit")
  const due = () => store().habits.filter((h) => h.kind !== "quit" && h.kind !== "tasks" && countsOn(store(), h, today()))
  const lists = () => due().filter((h) => h.items?.length)
  const checks = () => due().filter((h) => h.kind === "check" && !h.items?.length)
  const counts = () => due().filter((h) => h.kind === "count")
  const tasks = () => store().habits.filter((h) => h.kind === "tasks")
  const resting = () => store().habits.filter((h) => h.kind !== "quit" && h.kind !== "tasks" && !countsOn(store(), h, today()))
  // Notes earned but not read yet
  const notes = () => store().habits.filter((h) => isMine(h) && !h.noteSeen && earnedNote(store(), h, today()))
  // An odd card out takes the full width.
  const isWide = (index: number) => index === counts().length - 1 && index % 2 === 0

  return (
    <div class="mx-auto max-w-lg">
      <Hero quit={quits()[0]} mine={!!quits()[0] && isMine(quits()[0])} store={store()} today={today()} onOpen={open} />
      <Show when={store().habits.some((h) => h.kind !== "quit")}>
        <Week store={store()} today={today()} />
      </Show>

      <div class="space-y-3.5 px-5 pt-4">
        <For each={notes()}>
          {(habit) => (
            <section class="rounded-[18px] bg-[#FFEDB3] px-4 pt-3 pb-4">
              <h2 class="font-bold break-words">{t("habits.noteEarned", { name: habit.name })}</h2>
              <p class="text-sm">{t("habits.noteFromYou")}</p>
              <p class="mt-2 mb-3 text-[17px] break-words whitespace-pre-line">{habit.note}</p>
              <Button variant="secondary" class="bg-white [--edge:#E3BE57]" onClick={() => updateHabit(habit.id, { noteSeen: true })}>
                {t("habits.noteRead")}
              </Button>
            </section>
          )}
        </For>

        <For each={lists()}>
          {(habit) => <ItemTiles habit={habit} value={value(habit)} onChange={change(habit)} onOpen={() => open(habit)} />}
        </For>

        <Show when={counts().length > 0}>
          <div class="grid grid-cols-2 gap-1">
            <For each={counts()}>
              {(habit, index) => (
                <CountCard
                  habit={habit}
                  value={value(habit)}
                  onChange={change(habit)}
                  onOpen={() => open(habit)}
                  tint={tintAt(index())}
                  wide={isWide(index())}
                  class={
                    isWide(index())
                      ? "col-span-2 rounded-[18px]"
                      : index() % 2 === 0
                        ? "rounded-l-[18px] rounded-r-[6px]"
                        : "rounded-l-[6px] rounded-r-[18px]"
                  }
                />
              )}
            </For>
          </div>
        </Show>

        <Show when={checks().length > 0}>
          <div>
            <For each={checks()}>
              {(habit) => <CheckRow habit={habit} value={value(habit)} onChange={change(habit)} onOpen={() => open(habit)} />}
            </For>
          </div>
        </Show>

        <For each={tasks()}>
          {(habit) => (
            <section>
              <div class="flex items-baseline justify-between gap-3">
                <HabitName name={habit.name} onOpen={() => open(habit)} />
                <Show when={isMine(habit)}>
                  <a
                    href={`/habits/${habit.id}/schedule`}
                    class={cn("relative shrink-0 rounded-md text-sm font-bold text-secondary-foreground after:absolute after:-inset-x-1 after:-inset-y-3", focusRing)}
                  >
                    {t("habits.schedule")}
                  </a>
                </Show>
              </div>
              <Show
                when={isDue(habit, today())}
                fallback={<p class="flex h-[46px] items-center text-muted-foreground">{t("habits.dayOffToday")}</p>}
              >
                <ChoreRow habit={habit} value={value(habit)} onChange={change(habit)} today={today()} />
              </Show>
            </section>
          )}
        </For>

        <For each={quits().slice(1)}>
          {(habit) => (
            <div class="flex items-center justify-between gap-3 rounded-[18px] px-3.5 py-2.5" style={{ background: TINTS[1].fill }}>
              <div class="min-w-0">
                <HabitName name={habit.name} onOpen={() => open(habit)} class="text-base" />
                <p class="text-sm">
                  <b class="text-[34px] leading-tight tabular-nums">{cleanDays(habit, today())}</b> {t("habits.inARow")}
                </p>
              </div>
              <Show when={isMine(habit)}>
                <Button variant="secondary" class="bg-white [--edge:#E3BE57]" onClick={() => startAgain(habit, today())}>
                  {t("habits.startAgain")}
                </Button>
              </Show>
            </div>
          )}
        </For>

        <Show when={resting().length > 0}>
          <section>
            <p class="text-sm font-semibold text-muted-foreground">{t("habits.notToday")}</p>
            <For each={resting()}>
              {(habit) => (
                <div class="flex min-h-11 items-center justify-between gap-3 text-muted-foreground">
                  <HabitName name={habit.name} onOpen={() => open(habit)} class="text-base" />
                  <span class="shrink-0 text-sm">{habit.weekdays!.map((day) => weekdayName(day, "short")).join(", ")}</span>
                </div>
              )}
            </For>
          </section>
        </Show>

        <For each={store().groups ?? []}>
          {(group) => (
            <a href={`/habits/group/${group.id}`} class={cn("flex min-h-14 items-center gap-3 rounded-[18px] bg-[#CFD3F3] px-3.5", focusRing)}>
              <b class="min-w-0 flex-1 truncate">{group.name}</b>
              <span class="flex -space-x-2">
                <For each={peopleOf(group, me).slice(0, 4)}>{(person) => (
                    <span class="rounded-full ring-2 ring-white">
                      <Avatar person={person} />
                    </span>
                  )}</For>
              </span>
              <ChevronRight class="size-5 shrink-0" />
            </a>
          )}
        </For>

        <div class="flex flex-wrap gap-2.5">
          <a href="/habits/new" class={buttonVariants({ variant: "secondary" })}>
            <Plus stroke-width={2.8} />
            {t("habits.add")}
          </a>
          <Button variant="outline" onClick={() => setTogether(true)}>
            <Users />
            {t("habits.together")}
          </Button>
        </div>
      </div>

      <HabitSheet
        habit={store().habits.find((h) => h.id === openId())}
        store={store()}
        today={today()}
        me={me}
        onReflect={(habit) => {
          setOpenId(undefined)
          setReflectId(habit.id)
        }}
        onClose={() => setOpenId(undefined)}
      />
      <ReflectSheet
        habit={store().habits.find((h) => h.id === reflectId())}
        store={store()}
        today={today()}
        onClose={() => setReflectId(undefined)}
      />
      <TogetherSheet open={together()} onOpenChange={setTogether} onDone={() => {}} />
    </div>
  )
}
