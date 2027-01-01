import { createSignal, For, onSettled, Show } from "solid-js"
import { ChevronRight, Plus, SlidersHorizontal, Users } from "@lucide/solid"
import { toast } from "solid-sonner"
import { Sunrise } from "~/components/habits/art"
import { HabitCalendar } from "~/components/habits/calendar"
import { Avatar, focusRing, FriendsDone, peopleOf, tintAt, TINTS } from "~/components/habits/parts"
import { CheerCards, NoteCards } from "~/components/habits/notes"
import { HabitSheet, InviteSheet, ReflectSheet, TogetherSheet } from "~/components/habits/sheets"
import { CheckRow, ChoreRow, CountCard, HabitName, ItemTiles } from "~/components/habits/views"
import { QadhaRow } from "~/components/qadha/QadhaRow"
import { Button, buttonVariants } from "~/components/ui/button"
import { startHabitSync } from "~/lib/habit-sync"
import {
  asksReflection,
  cleanDays,
  countsOn,
  earnedNote,
  isDone,
  isDue,
  linkOf,
  memberDone,
  restartQuit,
  setValue,
  updateHabit,
  useHabitStore,
  valueOn,
  type Habit,
  type HabitStore,
} from "~/lib/habits"
import { t } from "~/lib/i18n"
import { offerInstall } from "~/lib/install-prompt"
import { readStoredSession } from "~/lib/supabase"
import { cn } from "~/lib/utils"
import { weekdayName } from "~/lib/weekdays"
import { wibDateKey } from "~/lib/wib"

// Each habit sits on its own surface, so one row can't be mistaken for the next.
const ROW_CARD = "rounded-[14px] bg-muted px-3.5 py-1.5"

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
      <a
        href="/settings"
        aria-label={t("nav.settings")}
        class={cn("absolute top-2 right-2.5 z-10 grid size-11 place-items-center rounded-lg", focusRing)}
      >
        <SlidersHorizontal class="size-[22px]" />
      </a>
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

export default function Habits() {
  const store = useHabitStore()
  // The app can stay open past midnight.
  const [today, setToday] = createSignal(wibDateKey())
  const [openId, setOpenId] = createSignal<string | undefined>()
  const [reflectId, setReflectId] = createSignal<string | undefined>()
  const [together, setTogether] = createSignal(false)
  const [invitingId, setInvitingId] = createSignal<string | undefined>()
  const me = readStoredSession()?.user.id
  onSettled(() => {
    const refresh = () => setToday(wibDateKey())
    document.addEventListener("visibilitychange", refresh)
    const stopSync = startHabitSync()
    const stopOffer = offerInstall()
    return () => {
      document.removeEventListener("visibilitychange", refresh)
      stopSync()
      stopOffer()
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
  // The others in a habit that each does themselves
  const friends = (habit: Habit) => (
    <Show when={habit.each && peopleOf(store().groups?.find((g) => g.id === habit.groupId), me).filter((p) => p.id !== me)}>
      {(people) => (
        <Show when={people().length > 0}>
          <FriendsDone
            people={people()}
            done={people()
              .filter((p) => memberDone(store(), habit, today(), p.id, me))
              .map((p) => p.id)}
          />
        </Show>
      )}
    </Show>
  )

  const quits = () => store().habits.filter((h) => h.kind === "quit")
  const due = () => store().habits.filter((h) => h.kind !== "quit" && h.kind !== "tasks" && (countsOn(store(), h, today()) || h.paidOff))
  const lists = () => due().filter((h) => h.items?.length)
  const checks = () => due().filter((h) => h.kind === "check" && !h.items?.length)
  const counts = () => due().filter((h) => h.kind === "count")
  const tasks = () => store().habits.filter((h) => h.kind === "tasks")
  const resting = () => store().habits.filter((h) => h.kind !== "quit" && h.kind !== "tasks" && !countsOn(store(), h, today()) && !h.paidOff)
  // Notes earned but not read yet
  const notes = () => store().habits.filter((h) => isMine(h) && !h.noteSeen && earnedNote(store(), h, today()))
  // An odd card out takes the full width.
  const isWide = (index: number) => index === counts().length - 1 && index % 2 === 0

  return (
    <div class="mx-auto max-w-lg">
      <Hero quit={quits()[0]} mine={!!quits()[0] && isMine(quits()[0])} store={store()} today={today()} onOpen={open} />
      <Show when={store().habits.some((h) => h.kind !== "quit")}>
        <HabitCalendar store={store()} today={today()} />
      </Show>

      <div class="space-y-3.5 px-5 pt-4">
        <Show when={notes().length > 0}>
          <NoteCards habits={notes()} onRead={(habit) => updateHabit(habit.id, { noteSeen: true })} />
        </Show>

        <CheerCards store={store()} me={me} />

        <For each={lists()}>
          {(habit) => (
            <ItemTiles habit={habit} value={value(habit)} onChange={change(habit)} onOpen={() => open(habit)} note={friends(habit)} />
          )}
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
                  note={friends(habit)}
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
          <div class="space-y-1.5">
            <For each={checks()}>
              {(habit) => (
                <div class={ROW_CARD}>
                  <Show
                    when={linkOf(habit) === "qadha"}
                    fallback={
                      <CheckRow habit={habit} value={value(habit)} onChange={change(habit)} onOpen={() => open(habit)} note={friends(habit)} />
                    }
                  >
                    <QadhaRow habit={habit} value={value(habit)} onOpen={() => open(habit)} />
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>

        <For each={tasks()}>
          {(habit) => (
            <section class={ROW_CARD}>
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
              {friends(habit)}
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
            <div class="divide-y">
            <For each={resting()}>
              {(habit) => (
                <div class="flex min-h-11 items-center justify-between gap-3 text-muted-foreground">
                  <HabitName name={habit.name} onOpen={() => open(habit)} class="text-base" />
                  <span class="shrink-0 text-sm">{habit.weekdays!.map((day) => weekdayName(day, "short")).join(", ")}</span>
                </div>
              )}
            </For>
            </div>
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
        onInvite={(group) => {
          setOpenId(undefined)
          setInvitingId(group.id)
        }}
        onClose={() => setOpenId(undefined)}
      />
      <InviteSheet group={store().groups?.find((g) => g.id === invitingId())} onClose={() => setInvitingId(undefined)} />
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
