import { createSignal, For, Match, onSettled, Show, Switch } from "solid-js"
import { useNavigate, useParams } from "@solidjs/router"
import { Plus, Users } from "@lucide/solid"
import { HabitArt } from "~/components/habits/art"
import { Avatar, BackButton, MemberBar, peopleOf, tintAt, TickButton, type Person, type Tint } from "~/components/habits/parts"
import { InviteSheet, MembersSheet, NameForm, ReflectSheet } from "~/components/habits/sheets"
import { CheckRow, CountCard, HabitName, ItemTiles } from "~/components/habits/views"
import { NotFound } from "~/components/screens"
import { Button } from "~/components/ui/button"
import { track } from "~/lib/analytics"
import { daysOfMonth } from "~/lib/habit-calendar"
import { startHabitSync, syncHabits } from "~/lib/habit-sync"
import {
  addDays,
  amountOf,
  asksReflection,
  choreOn,
  cleanDays,
  daysTogether,
  hasCheered,
  sendCheer,
  isDone,
  isDue,
  setValue,
  useHabitStore,
  valueOn,
  weekdayOf,
  type Habit,
  type HabitGroup,
  type HabitStore,
} from "~/lib/habits"
import { locale, t } from "~/lib/i18n"
import { readStoredSession } from "~/lib/supabase"
import { MONDAY_FIRST, weekdayName } from "~/lib/weekdays"
import { cn } from "~/lib/utils"
import { wibDateKey } from "~/lib/wib"

// One row per member, for a habit everyone does themselves.
function EachCard(props: { habit: Habit; tint: Tint; people: Person[]; me?: string; store: HabitStore; today: string }) {
  const amount = (person: Person) => {
    const store = person.id === props.me ? props.store : { ...props.store, logs: props.store.others?.[person.id] ?? {} }
    return amountOf(props.habit, valueOn(store, props.today, props.habit.id))
  }
  // For a friend who finished today, once the server can keep cheers
  const cheer = (person: Person) => {
    if (!props.me || person.id === props.me || !props.store.cheers) return undefined
    const { done, of } = amount(person)
    return done >= of ? { day: props.today, habitId: props.habit.id, from: props.me, to: person.id } : undefined
  }
  return (
    <section class="rounded-[18px] px-3.5 pt-3 pb-2" style={{ background: props.tint.fill }}>
      <div class="flex items-baseline justify-between gap-3">
        <HabitName name={props.habit.name} class="text-[17px]" />
        <Show when={props.habit.kind === "count"}>
          <span class="shrink-0 text-sm">
            {props.habit.target} {props.habit.unit}
          </span>
        </Show>
      </div>
      <ul>
        <For each={props.people}>
          {(person) => (
            <MemberBar
              person={person}
              done={amount(person).done}
              of={amount(person).of}
              cheering={!!cheer(person)}
              action={
                <Show when={cheer(person)}>
                  {(c) => (
                    <Button
                      variant="secondary"
                      class="bg-white [--edge:var(--soft-edge)]"
                      aria-label={t("habits.cheerName", { name: person.label })}
                      disabled={hasCheered(props.store, c())}
                      onClick={() => {
                        sendCheer(c())
                        track("cheer_sent")
                      }}
                    >
                      <span aria-hidden="true">🌱</span>
                      {hasCheered(props.store, c()) ? t("habits.cheerSent") : t("habits.cheer")}
                    </Button>
                  )}
                </Show>
              }
            />
          )}
        </For>
      </ul>
    </section>
  )
}

// This week's dots, and how many days of this month at least two people finished.
function TogetherCard(props: { group: HabitGroup; store: HabitStore; today: string; me?: string }) {
  const month = () => daysOfMonth(props.today.slice(0, 7))
  const week = () => {
    const monday = addDays(props.today, -MONDAY_FIRST.indexOf(weekdayOf(props.today)))
    return [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n))
  }
  const count = () => daysTogether(props.store, props.group, month(), props.me).length
  const together = () => daysTogether(props.store, props.group, week(), props.me)
  const monthName = () => new Intl.DateTimeFormat(locale(), { month: "long", timeZone: "UTC" }).format(new Date(`${props.today}T00:00Z`))
  return (
    <section class="rounded-[18px] bg-[#D3F1D6] px-3.5 pt-3 pb-3.5">
      <p>
        <span class="text-[34px] leading-tight font-bold tabular-nums">{count()}</span>{" "}
        <b>{t("habits.daysTogether", { count: count(), month: monthName() })}</b>
      </p>
      <ul class="mt-2 grid grid-cols-7 justify-items-center">
        <For each={week()}>
          {(day) => (
            <li class="flex flex-col items-center gap-1 text-xs">
              <span class={cn("size-7 rounded-full", together().includes(day) ? "bg-primary" : "bg-white")}>
                <span class="sr-only">{together().includes(day) ? t("habits.together") : ""}</span>
              </span>
              {weekdayName(weekdayOf(day), "short")}
            </li>
          )}
        </For>
      </ul>
    </section>
  )
}

// This week's chores from today on; only today's can be ticked.
function ChoresCard(props: { habit: Habit; tint: Tint; people: Person[]; store: HabitStore; today: string }) {
  const days = () => [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(props.today, n)).filter((day) => isDue(props.habit, day))
  return (
    <section class="rounded-[18px] px-3.5 pt-3 pb-1.5" style={{ background: props.tint.fill }}>
      <HabitName name={props.habit.name} class="text-[17px]" />
      <ul>
        <For each={days()}>
          {(day) => {
            const person = () => props.people.find((p) => p.id === props.habit.who?.[weekdayOf(day)])
            return (
              <li class="flex h-[46px] items-center gap-2.5">
                <b class="w-9">{weekdayName(weekdayOf(day), "short")}</b>
                <span class="min-w-0 flex-1 truncate">{choreOn(props.habit, day)}</span>
                <Show when={person()}>
                  {(p) => (
                    <>
                      <span class="sr-only">{p().label}</span>
                      <Avatar person={p()} />
                    </>
                  )}
                </Show>
                <TickButton
                  checked={isDone(props.habit, valueOn(props.store, day, props.habit.id))}
                  label={choreOn(props.habit, day)}
                  disabled={day !== props.today}
                  onChange={(checked) => setValue(day, props.habit.id, checked ? 1 : 0)}
                />
              </li>
            )
          }}
        </For>
      </ul>
    </section>
  )
}

function Group(props: { group: HabitGroup }) {
  const navigate = useNavigate()
  const store = useHabitStore()
  const [today, setToday] = createSignal(wibDateKey())
  const [reflectId, setReflectId] = createSignal<string | undefined>()
  const [inviting, setInviting] = createSignal(false)
  const [managing, setManaging] = createSignal(false)
  const me = readStoredSession()?.user.id
  onSettled(() => {
    const refresh = () => setToday(wibDateKey())
    document.addEventListener("visibilitychange", refresh)
    const stopSync = startHabitSync()
    // Others' ticks arrive while the page is open
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") syncHabits().catch(() => {})
    }, 30_000)
    return () => {
      clearInterval(poll)
      document.removeEventListener("visibilitychange", refresh)
      stopSync()
    }
  })

  const people = () => peopleOf(props.group, me)
  const habits = () => store().habits.filter((h) => h.groupId === props.group.id)
  const unnamed = () => props.group.members?.some((m) => m.id === me && !m.name)
  const value = (habit: Habit) => valueOn(store(), today(), habit.id)
  const change = (habit: Habit) => (next: number) => {
    const asks = asksReflection(store(), habit, today(), next)
    setValue(today(), habit.id, next)
    if (asks) setReflectId(habit.id)
  }

  return (
    <div class="mx-auto max-w-lg">
      <div class="relative">
        <HabitArt scene="group" class="h-[196px]" />
        <BackButton floating onBack={() => navigate("/habits")} />
      </div>
      <div class="space-y-2.5 px-5 pt-3.5">
        <div class="mb-3.5 flex items-center justify-between gap-3">
          <h1 class="min-w-0 text-[22px] font-bold break-words">{props.group.name}</h1>
          <div class="flex shrink-0 gap-2">
            <Button variant="outline" aria-label={t("habits.members")} onClick={() => setManaging(true)}>
              <Users />
            </Button>
            <Button variant="secondary" onClick={() => setInviting(true)}>
              <Plus stroke-width={2.8} />
              {t("habits.invite")}
            </Button>
          </div>
        </div>
        <Show when={unnamed()}>
          <NameForm />
        </Show>
        <For each={habits()} fallback={<p class="text-muted-foreground">{t("habits.groupEmpty")}</p>}>
          {(habit, index) => {
            const tint = () => tintAt(index())
            return (
              <Switch>
                <Match when={habit.each}>
                  <EachCard habit={habit} tint={tint()} people={people()} me={me} store={store()} today={today()} />
                </Match>
                <Match when={habit.kind === "tasks"}>
                  <ChoresCard habit={habit} tint={tint()} people={people()} store={store()} today={today()} />
                </Match>
                <Match when={habit.kind === "count"}>
                  <CountCard habit={habit} value={value(habit)} onChange={change(habit)} tint={tint()} wide class="rounded-[18px]" />
                </Match>
                <Match when={habit.kind === "quit"}>
                  <section class="rounded-[18px] px-3.5 py-3" style={{ background: tint().fill }}>
                    <HabitName name={habit.name} class="text-[17px]" />
                    <p class="text-sm">
                      <b class="text-[34px] leading-tight tabular-nums">{cleanDays(habit, today())}</b> {t("habits.inARow")}
                    </p>
                  </section>
                </Match>
                <Match when={habit.items?.length}>
                  <ItemTiles habit={habit} value={value(habit)} onChange={change(habit)} />
                </Match>
                <Match when={habit.kind === "check"}>
                  <div class="rounded-[18px] px-3.5 py-1.5" style={{ background: tint().fill }}>
                    <CheckRow habit={habit} value={value(habit)} onChange={change(habit)} />
                  </div>
                </Match>
              </Switch>
            )
          }}
        </For>
        <Show when={people().length > 1 && habits().some((h) => h.each)}>
          <TogetherCard group={props.group} store={store()} today={today()} me={me} />
        </Show>
      </div>
      <ReflectSheet
        habit={habits().find((h) => h.id === reflectId())}
        store={store()}
        today={today()}
        onClose={() => setReflectId(undefined)}
      />
      <InviteSheet group={inviting() ? props.group : undefined} onClose={() => setInviting(false)} />
      <MembersSheet
        group={props.group}
        people={people()}
        me={me}
        open={managing()}
        onClose={() => setManaging(false)}
        onLeft={() => navigate("/habits", { replace: true })}
      />
    </div>
  )
}

export default function HabitGroupPage() {
  const params = useParams<{ groupId: string }>()
  const store = useHabitStore()
  return (
    <Show when={store().groups?.find((g) => g.id === params.groupId)} fallback={<NotFound />}>
      {(group) => <Group group={group()} />}
    </Show>
  )
}
