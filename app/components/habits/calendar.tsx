import type { JSX } from "@solidjs/web"
import { createMemo, createSignal, For, Show } from "solid-js"
import { Check, ChevronLeft, ChevronRight } from "@lucide/solid"
import { Sheet } from "~/components/ui/sheet"
import { TabsContent, TabsList, TabsRoot } from "~/components/ui/tabs"
import { formatFullDate, formatMonth } from "~/lib/format"
import {
  addMonths,
  columnOf,
  daysOfMonth,
  habitsOnDay,
  habitStarts,
  levelOf,
  monthsOfYear,
  progressOn,
  type DayLevel,
} from "~/lib/habit-calendar"
import { addDays, amountOf, choreOn, habitOn, valueOn, weekdayOf, type Habit, type HabitStore } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"
import { MONDAY_FIRST, weekdayName } from "~/lib/weekdays"
import { focusRing } from "./parts"

const VIEWS = ["week", "month", "year"] as const
type View = (typeof VIEWS)[number]
// A new key, so views saved while Month was the default don't override the Week default.
const VIEW_KEY = "qadha:habit-calendar:v2"

function savedView(): View {
  try {
    const saved = localStorage.getItem(VIEW_KEY) as View
    if (VIEWS.includes(saved)) return saved
  } catch {
    // storage unavailable: the default
  }
  return "week"
}

// The more of a day is done, the deeper its green.
const FILL: Record<DayLevel, string> = {
  0: "bg-[#E4EEE6]",
  1: "bg-[#C3E8CA]",
  2: "bg-[#8FD3A0]",
  3: "bg-[#5DBD7D]",
  4: "bg-[#237A54] text-white",
}
const LEVELS: DayLevel[] = [0, 1, 2, 3, 4]

const dayDate = (day: string) => formatFullDate(new Date(`${day}T00:00`))

export function HabitCalendar(props: { store: HabitStore; today: string }) {
  const [view, setView] = createSignal<View>(savedView())
  // Unset = the current month, also after midnight on the last day of one.
  const [picked, setPicked] = createSignal<string | undefined>()
  // Kept while the sheet closes, so its text stays during the animation.
  const [day, setDay] = createSignal<string | undefined>()
  const [open, setOpen] = createSignal(false)

  const month = () => picked() ?? props.today.slice(0, 7)
  const year = () => month().slice(0, 4)
  const starts = createMemo(() => habitStarts(props.store))
  const firstMonth = () =>
    props.store.habits
      .filter((h) => h.kind !== "quit")
      .map((h) => starts().get(h.id)!.slice(0, 7))
      .reduce((a, b) => (b < a ? b : a), props.today.slice(0, 7))
  const progress = (key: string) => (key > props.today ? undefined : progressOn(props.store, starts(), key))
  const fullDays = (days: string[]) => days.filter((key) => levelOf(progress(key) ?? 0) === 4).length

  const show = (next: View) => {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // storage unavailable: it lasts for this visit
    }
  }
  const openDay = (key: string) => {
    setDay(key)
    setOpen(true)
  }

  return (
    <section aria-label={t("habitCalendar.title")} class="px-4 pt-3.5">
      <TabsRoot value={view()} onChange={(next) => show(next as View)}>
        <TabsList label={t("habitCalendar.title")} tabs={VIEWS.map((value) => ({ value, label: t(`habitCalendar.${value}`) }))} />

        <TabsContent value="week" class="pt-3">
          <ol class="grid grid-cols-7 gap-1">
            <For each={[-6, -5, -4, -3, -2, -1, 0].map((offset) => addDays(props.today, offset))}>
              {(key) => (
                <li>
                  <span aria-hidden="true" class="mb-1 block text-center text-[13px] text-muted-foreground">
                    {weekdayName(weekdayOf(key), "short")}
                  </span>
                  <DayCell day={key} today={props.today} progress={progress(key)} onOpen={openDay} />
                </li>
              )}
            </For>
          </ol>
        </TabsContent>

        <TabsContent value="month" class="pt-1.5">
          <Period
            title={formatMonth(month())}
            previous={t("calendar.previous")}
            next={t("calendar.next")}
            onPrevious={month() > firstMonth() ? () => setPicked(addMonths(month(), -1)) : undefined}
            onNext={month() < props.today.slice(0, 7) ? () => setPicked(addMonths(month(), 1)) : undefined}
          />
          <div aria-hidden="true" class="grid grid-cols-7 gap-1 pb-1 text-center text-[13px] text-muted-foreground">
            <For each={MONDAY_FIRST}>{(weekday) => <span>{weekdayName(weekday, "short")}</span>}</For>
          </div>
          <ol class="grid grid-cols-7 gap-1">
            <For each={daysOfMonth(month())}>
              {(key, index) => (
                <li style={{ "grid-column-start": index() === 0 ? columnOf(key) : undefined }}>
                  <DayCell day={key} today={props.today} progress={progress(key)} onOpen={openDay} />
                </li>
              )}
            </For>
          </ol>
          <Summary count={fullDays(daysOfMonth(month()))} />
        </TabsContent>

        <TabsContent value="year" class="pt-1.5">
          <Period
            title={year()}
            previous={t("habitCalendar.previousYear")}
            next={t("habitCalendar.nextYear")}
            onPrevious={year() > firstMonth().slice(0, 4) ? () => setPicked(addMonths(month(), -12)) : undefined}
            onNext={
              year() < props.today.slice(0, 4)
                ? () => {
                    const next = addMonths(month(), 12)
                    setPicked(next < props.today.slice(0, 7) ? next : undefined)
                  }
                : undefined
            }
          />
          <ol class="grid grid-cols-3 gap-x-3 gap-y-3.5">
            <For each={monthsOfYear(year())}>
              {(key) => {
                const count = () => fullDays(daysOfMonth(key))
                return (
                  <li>
                    <button
                      type="button"
                      disabled={key > props.today.slice(0, 7)}
                      aria-label={`${formatMonth(key)}, ${t("habitCalendar.fullDays", { count: count() })}`}
                      onClick={() => {
                        setPicked(key)
                        show("month")
                      }}
                      class={cn("block w-full cursor-pointer rounded-md text-left disabled:cursor-default disabled:opacity-45", focusRing)}
                    >
                      <span class="flex items-baseline justify-between pb-1">
                        <b class={cn("text-sm", key === props.today.slice(0, 7) && "text-primary")}>{formatMonth(key, "short")}</b>
                        <Show when={count() > 0}>
                          <span class="text-[13px] font-semibold text-muted-foreground tabular-nums">{count()}</span>
                        </Show>
                      </span>
                      <span class="grid grid-cols-7 gap-[2px]">
                        <For each={daysOfMonth(key)}>
                          {(date, index) => (
                            <i
                              style={{ "grid-column-start": index() === 0 ? columnOf(date) : undefined }}
                              class={cn(
                                "aspect-square rounded-[3px]",
                                progress(date) === undefined ? "bg-[#F1F6F2]" : FILL[levelOf(progress(date)!)],
                                date === props.today && "ring-2 ring-foreground"
                              )}
                            />
                          )}
                        </For>
                      </span>
                    </button>
                  </li>
                )
              }}
            </For>
          </ol>
          <Summary count={fullDays(monthsOfYear(year()).flatMap(daysOfMonth))} />
        </TabsContent>
      </TabsRoot>

      <Sheet open={open()} onOpenChange={setOpen} title={day() ? dayDate(day()!) : ""}>
        <Show when={day()}>{(key) => <DayHabits store={props.store} starts={starts()} day={key()} />}</Show>
      </Sheet>
    </section>
  )
}

function Period(props: { title: string; previous: string; next: string; onPrevious?: () => void; onNext?: () => void }) {
  const arrow = (label: string, icon: JSX.Element, go?: () => void) => (
    <button
      type="button"
      aria-label={label}
      disabled={!go}
      onClick={() => go?.()}
      class={cn("grid size-11 cursor-pointer place-items-center rounded-lg disabled:cursor-default disabled:opacity-30", focusRing)}
    >
      {icon}
    </button>
  )
  return (
    <div class="flex items-center justify-between">
      {arrow(props.previous, <ChevronLeft class="size-5" />, props.onPrevious)}
      <h2 aria-live="polite" class="text-lg font-bold">
        {props.title}
      </h2>
      {arrow(props.next, <ChevronRight class="size-5" />, props.onNext)}
    </div>
  )
}

function DayCell(props: { day: string; today: string; progress: number | undefined; onOpen: (day: string) => void }) {
  const label = () =>
    props.progress === undefined
      ? t("habits.dayNothing", { day: dayDate(props.day) })
      : t("habits.dayProgress", { day: dayDate(props.day), percent: Math.round(props.progress * 100) })
  return (
    <button
      type="button"
      aria-label={label()}
      aria-current={props.day === props.today ? "date" : undefined}
      disabled={props.progress === undefined}
      data-level={props.progress === undefined ? undefined : levelOf(props.progress)}
      onClick={() => props.onOpen(props.day)}
      class={cn(
        "block h-10 w-full cursor-pointer rounded-[10px] text-[15px] font-semibold tabular-nums transition-colors disabled:cursor-default disabled:font-normal disabled:text-muted-foreground",
        props.progress !== undefined && FILL[levelOf(props.progress)],
        props.day === props.today && "ring-2 ring-primary ring-offset-1",
        focusRing
      )}
    >
      {Number(props.day.slice(8))}
    </button>
  )
}

function Summary(props: { count: number }) {
  return (
    <div class="flex items-center justify-between gap-3 pt-3">
      <p class="font-bold">{t("habitCalendar.fullDays", { count: props.count })}</p>
      <p aria-hidden="true" class="flex items-center gap-1 text-[13px] text-muted-foreground">
        {t("habitCalendar.less")}
        <For each={LEVELS}>{(level) => <i class={cn("size-3 rounded-[3px]", FILL[level])} />}</For>
        {t("habitCalendar.more")}
      </p>
    </div>
  )
}

// What was due on one day and how it went.
function DayHabits(props: { store: HabitStore; starts: Map<string, string>; day: string }) {
  const amount = (habit: Habit) => {
    const { done, of } = amountOf(habitOn(habit, props.day), valueOn(props.store, props.day, habit.id))
    if (of === 1) return undefined
    return habit.kind === "count"
      ? `${done} ${t("habits.of", { target: of, unit: habit.unit ?? "" })}`
      : t("habits.outOf", { done, of })
  }
  return (
    <ul class="divide-y divide-border">
      <For each={habitsOnDay(props.store, props.starts, props.day)}>
        {({ habit, progress }) => (
          <li class="flex min-h-12 items-center gap-3 py-2">
            <span class={cn("grid size-7 shrink-0 place-items-center rounded-full", FILL[levelOf(progress)])}>
              <Show when={progress >= 1}>
                <Check class="size-4" stroke-width={3} aria-hidden="true" />
              </Show>
            </span>
            <span class="min-w-0 flex-1 font-semibold break-words">
              {habit.kind === "tasks" ? choreOn(habit, props.day) : habit.name}
            </span>
            <span class="shrink-0 text-sm text-muted-foreground">
              {amount(habit) ?? (progress >= 1 ? t("habitCalendar.done") : t("habitCalendar.notDone"))}
            </span>
          </li>
        )}
      </For>
    </ul>
  )
}
