import { createMemo, createSignal, For, lazy, Loading, Show } from "solid-js"
import { ArrowLeft, CalendarDays, CloudUpload, SlidersHorizontal } from "@lucide/solid"
import { FastingCard } from "~/components/fasting/FastingCard"
import { PrayerBand } from "~/components/prayer/PrayerBand"
import { Button, buttonVariants } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/surface"
import { formatDaysLeft, formatTodayDate } from "~/lib/format"
import { t } from "~/lib/i18n"
import {
  PRAYERS,
  countByPrayer,
  useFastingRemaining,
  usePendingOps,
  usePrayerRemaining,
  useTodayPrayerLog,
  type Prayer,
} from "~/lib/queries/use-remaining"
import { cn } from "~/lib/utils"
import { visiblePrayers } from "~/lib/visible-prayers"

// These pull in the dialog, calendar and date-fns. They render (closed) on mount, which starts
// their download right after first paint instead of blocking it.
const FastingLogSheet = lazy(() =>
  import("~/components/fasting/FastingLogSheet").then((m) => ({ default: m.FastingLogSheet }))
)
const DayLogSheet = lazy(() => import("~/components/prayer/DayLogSheet").then((m) => ({ default: m.DayLogSheet })))
const QadhaCalendar = lazy(() =>
  import("~/components/calendar/QadhaCalendar").then((m) => ({ default: m.QadhaCalendar }))
)

export default function Log() {
  const prayers = usePrayerRemaining()
  const fasting = useFastingRemaining()
  const today = useTodayPrayerLog()
  const pending = usePendingOps()
  const [fastingOpen, setFastingOpen] = createSignal(false)
  // undefined = all prayers ("Log by day"); a prayer = that band's calendar icon
  const [dayLogPrayer, setDayLogPrayer] = createSignal<Prayer | undefined>()
  const [dayLogOpen, setDayLogOpen] = createSignal(false)

  const todayCounts = createMemo(() => countByPrayer(today()))
  const shown = createMemo(() => visiblePrayers(PRAYERS, prayers(), new Set(today().map((e) => e.prayer))))
  // In days of all five prayers; null once everything is paid off.
  const timeLeft = () => {
    const rows = prayers()
    return rows && formatDaysLeft(Math.ceil(rows.reduce((sum, r) => sum + r.displayRemaining, 0) / 5), t)
  }

  const openDayLog = (prayer?: Prayer) => {
    setDayLogPrayer(() => prayer)
    setDayLogOpen(true)
  }

  return (
    <div class="mx-auto max-w-lg">
      <header class="bg-secondary px-5 pt-3 pb-3.5">
        <div class="flex items-center justify-between">
          <div class="flex items-center">
            <a
              href="/habits"
              aria-label={t("common.back")}
              class="-ml-3 grid size-11 place-items-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-foreground"
            >
              <ArrowLeft class="size-[22px]" />
            </a>
            <p class="text-[15px]">{formatTodayDate()}</p>
          </div>
          <a
            href="/settings"
            aria-label={t("nav.settings")}
            class="-mr-2.5 grid size-11 place-items-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-foreground"
          >
            <SlidersHorizontal class="size-[22px]" />
          </a>
        </div>
        <h1 class="mt-1 text-[38px] leading-[1.02] font-bold tracking-tight text-balance">
          <span class="sr-only">{t("log.title")}: </span>
          <Show when={prayers()} fallback={<Skeleton class="h-10 w-64 bg-foreground/10" />}>
            {timeLeft() ? t("log.left", { duration: timeLeft() }) : t("log.allPrayersPaidOff")}
          </Show>
        </h1>
        <div class="mt-2 flex min-h-11 items-center justify-between gap-3">
          <div class="text-[15px]">
            <p>{t("log.doneToday", { count: today().length })}</p>
            <Show when={pending().length > 0}>
              <p class="flex items-center gap-1.5 text-sm">
                <CloudUpload class="size-4 shrink-0" />
                {t("log.pendingSync", { count: pending().length })}
              </p>
            </Show>
          </div>
          <Button variant="secondary" class="bg-background" onClick={() => openDayLog()}>
            <CalendarDays />
            {t("log.logByDay")}
          </Button>
        </div>
      </header>

      {/* Recording never waits on data: only the counts fill in once loaded. */}
      <ul>
        <For each={shown()}>
          {(prayer) => (
            <PrayerBand
              prayer={prayer}
              remaining={prayers()?.find((r) => r.prayer === prayer)?.displayRemaining}
              todayCount={todayCounts()[prayer]}
              onPickDate={() => openDayLog(prayer)}
            />
          )}
        </For>
      </ul>

      <FastingCard remaining={fasting()?.displayRemaining} onLog={() => setFastingOpen(true)} />

      <section class="px-3.5 pt-3 pb-6">
        <Loading fallback={<Skeleton class="h-[22rem] rounded-xl" />}>
          <QadhaCalendar />
        </Loading>
        <a href="/history" class={cn(buttonVariants({ variant: "outline" }), "mt-5 flex w-full")}>
          {t("calendar.viewHistory")}
        </a>
        <a href="/log/why" class={cn(buttonVariants({ variant: "ghost" }), "mt-3.5 flex w-full")}>
          {t("whyQadha.title")}
        </a>
      </section>

      <Loading>
        <FastingLogSheet open={fastingOpen()} onOpenChange={setFastingOpen} />
        <DayLogSheet open={dayLogOpen()} onOpenChange={setDayLogOpen} todayDone={today()} prayer={dayLogPrayer()} />
      </Loading>
    </div>
  )
}
