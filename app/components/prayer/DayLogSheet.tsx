import { createMemo, createSignal, For, Show } from "solid-js"
import { eachDayOfInterval, format } from "date-fns"
import { Check } from "@lucide/solid"
import { Button } from "~/components/ui/button"
import { RangePicker, type DayRange } from "~/components/ui/calendar"
import { Sheet } from "~/components/ui/sheet"
import { t } from "~/lib/i18n"
import { logAnchored } from "~/lib/log-actions"
import type { DayEntry } from "~/lib/outbox"
import { PRAYERS, loggedCells, useDatePrayerLog, type Prayer } from "~/lib/queries/use-remaining"
import { cn } from "~/lib/utils"
import { wibDateKey, wibNoonIso, wibYesterdayKey } from "~/lib/wib"
import { PrayerIcon, SKY } from "./sky"

interface DayLogProps {
  // Today's log comes from the always-fresh cache, so today works offline without a fetch.
  todayDone: DayEntry[]
  // Limit the sheet to one prayer (opened from that prayer's band); omit for all five.
  prayer?: Prayer
}

const toKey = (date: Date) => format(date, "yyyy-MM-dd")
function toDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number)
  return new Date(y, m - 1, d)
}

// Day(s) first, then a grid of prayer made up x prayer it was done after: "Fajr after Fajr, Dhuhr and
// Maghrib yesterday", or the same cells over a whole range of days, in one sheet and one save.
export function DayLogSheet(props: DayLogProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={props.prayer ? t("dayLog.titleOne", { prayer: t(`prayers.${props.prayer}`) }) : t("dayLog.title")}
    >
      <DayLogForm todayDone={props.todayDone} prayer={props.prayer} onDone={() => props.onOpenChange(false)} />
    </Sheet>
  )
}

// Mounted only while the sheet is open, so every opening starts from yesterday with nothing ticked.
function DayLogForm(props: DayLogProps & { onDone: () => void }) {
  const todayKey = wibDateKey()
  const yesterdayKey = wibYesterdayKey()
  const [range, setRange] = createSignal<DayRange>({ start: toDate(yesterdayKey), end: toDate(yesterdayKey) })
  const [selected, setSelected] = createSignal<ReadonlySet<string>>(new Set())
  const [showCalendar, setShowCalendar] = createSignal(false)

  const dayKeys = createMemo(() => eachDayOfInterval(range()).map(toKey))
  const multiDay = () => dayKeys().length > 1
  // Only a single day can show what is already logged; over a range every ticked cell is logged.
  const singleDay = () => (multiDay() ? null : dayKeys()[0])
  const isToday = () => singleDay() === todayKey
  const dateLog = useDatePrayerLog(() => (isToday() ? null : singleDay()))
  const loading = () => !multiDay() && !isToday() && dateLog() === undefined
  const logged = createMemo(() => loggedCells(multiDay() ? [] : isToday() ? props.todayDone : (dateLog() ?? [])))

  const pickDays = (next: DayRange) => {
    setRange(next)
    setSelected(new Set<string>())
  }
  const pickDay = (key: string) => pickDays({ start: toDate(key), end: toDate(key) })

  const toggle = (cell: string) => {
    const next = new Set(selected())
    if (!next.delete(cell)) next.add(cell)
    setSelected(next)
  }

  const rows = () => (props.prayer ? [props.prayer] : PRAYERS)
  const ticked = createMemo(() =>
    rows().flatMap((prayer) =>
      PRAYERS.map((anchor) => ({ prayer, anchor })).filter(({ anchor }) => {
        const cell = `${prayer}:${anchor}`
        return selected().has(cell) && !logged().has(cell)
      })
    )
  )

  const save = () => {
    logAnchored(ticked(), isToday() ? undefined : dayKeys().map(wibNoonIso))
    props.onDone()
  }

  const hint = () => {
    if (loading()) return t("dayLog.checking")
    const { start, end } = range()
    return multiDay()
      ? t("dayLog.pickRange", { from: format(start, "d MMM"), to: format(end, "d MMM yyyy"), count: dayKeys().length })
      : t("dayLog.pick", { date: format(start, "d MMM yyyy") })
  }

  return (
    <>
      <div class="flex gap-2">
        <Button
          variant={singleDay() === yesterdayKey ? "default" : "outline"}
          class="flex-1"
          aria-pressed={singleDay() === yesterdayKey ? "true" : "false"}
          onClick={() => pickDay(yesterdayKey)}
        >
          {t("prayerCard.yesterday")}
        </Button>
        <Button
          variant={isToday() ? "default" : "outline"}
          class="flex-1"
          aria-pressed={isToday() ? "true" : "false"}
          onClick={() => pickDay(todayKey)}
        >
          {t("prayerCard.today")}
        </Button>
        <Button
          variant="outline"
          class="flex-1"
          aria-expanded={showCalendar() ? "true" : "false"}
          onClick={() => setShowCalendar(!showCalendar())}
        >
          {t("dayLog.otherDate")}
        </Button>
      </div>
      <Show when={showCalendar()}>
        <RangePicker value={range()} onChange={pickDays} />
      </Show>

      <p class="text-sm text-muted-foreground">{hint()}</p>
      <div class="grid grid-cols-[4rem_repeat(5,1fr)] items-center gap-x-1.5 gap-y-2">
        <span class="text-xs leading-tight text-muted-foreground">{t("dayLog.afterHint")}</span>
        <For each={PRAYERS}>
          {(anchor) => <PrayerIcon prayer={anchor} label={t(`prayers.${anchor}`)} class="h-[34px] w-8 justify-self-center" />}
        </For>
        <For each={rows()}>
          {(prayer) => (
            <>
              <span class="text-sm font-semibold">{t(`prayers.${prayer}`)}</span>
              <For each={PRAYERS}>
                {(anchor) => {
                  const cell = `${prayer}:${anchor}`
                  const done = () => logged().has(cell)
                  const on = () => done() || selected().has(cell)
                  return (
                    <button
                      type="button"
                      aria-pressed={on() ? "true" : "false"}
                      aria-label={t("dayLog.cell", {
                        prayer: t(`prayers.${prayer}`),
                        anchor: t(`prayers.${anchor}`),
                      })}
                      disabled={loading() || done()}
                      onClick={() => toggle(cell)}
                      class={cn(
                        "grid h-11 cursor-pointer place-items-center rounded-lg border-2 border-transparent outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default",
                        done() && "opacity-60"
                      )}
                      style={{ background: SKY[prayer].band, "border-color": on() ? SKY[prayer].ink : "transparent" }}
                    >
                      <Show when={on()}>
                        <Check class="size-5" stroke-width={3} style={{ color: SKY[prayer].ink }} />
                      </Show>
                    </button>
                  )
                }}
              </For>
            </>
          )}
        </For>
      </div>
      <Button class="w-full" disabled={ticked().length === 0} onClick={save}>
        {multiDay()
          ? t("dayLog.saveDays", { count: ticked().length, days: dayKeys().length })
          : t("dayLog.save", { count: ticked().length })}
      </Button>
    </>
  )
}
