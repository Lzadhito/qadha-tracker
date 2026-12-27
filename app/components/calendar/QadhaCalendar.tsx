import { createMemo, createSignal, For, Show } from "solid-js"
import { format } from "date-fns"
import { Moon, SKY } from "~/components/prayer/sky"
import { MonthGrid } from "~/components/ui/calendar"
import { formatFullDate } from "~/lib/format"
import { t } from "~/lib/i18n"
import { markDays, type DayMarks } from "~/lib/month-qadha"
import { useMonthQadha } from "~/lib/queries/use-month-qadha"
import { PRAYERS } from "~/lib/queries/use-remaining"
import { wibDateKey } from "~/lib/wib"
import { DayEntriesSheet } from "./DayEntriesSheet"

// Month view with, for each day, a line per prayer made up and a moon for a fast. Tapping a marked
// day lists what was done.
export function QadhaCalendar() {
  const [focused, setFocused] = createSignal(new Date())
  const month = createMemo(() => format(focused(), "yyyy-MM"))
  const days = useMonthQadha(month)
  const marks = createMemo(() => markDays(days()))
  // Kept while the sheet closes, so its text stays during the animation.
  const [day, setDay] = createSignal(wibDateKey())
  const [open, setOpen] = createSignal(false)

  const openDay = (date: Date | null) => {
    const key = date && format(date, "yyyy-MM-dd")
    if (!key || !days().has(key)) return
    setDay(key)
    setOpen(true)
  }

  const label = (date: Date) => {
    const count = marks().get(format(date, "yyyy-MM-dd"))?.count
    const text = formatFullDate(date)
    return count ? `${text}, ${t("calendar.hasQadha", { count })}` : text
  }

  return (
    <>
      <MonthGrid
        root={{
          selectionMode: "single",
          value: null, // a tap opens the day and never leaves it selected
          onChange: openDay,
          focusedValue: focused(),
          onFocusChange: setFocused,
        }}
        day="h-12 bg-muted pt-1 font-medium data-[outside-month]:invisible data-[today]:font-bold data-[today]:ring-2 data-[today]:ring-primary"
        dayLabel={label}
        marks={(date) => (
          <Show when={format(date, "yyyy-MM") === month() && marks().get(format(date, "yyyy-MM-dd"))}>
            {(mark) => <DayMark marks={mark()} />}
          </Show>
        )}
      />
      <DayEntriesSheet open={open()} dayKey={day()} entries={days().get(day()) ?? []} onOpenChange={setOpen} />
    </>
  )
}

// Every prayer keeps its own place, so a pattern over several days is easy to see.
function DayMark(props: { marks: DayMarks }) {
  return (
    <span aria-hidden="true" class="pointer-events-none">
      <span class="absolute inset-x-0 bottom-0 grid h-5 grid-rows-5 overflow-hidden rounded-b-lg">
        <For each={PRAYERS}>
          {(prayer) => (
            <span
              data-mark={props.marks.prayers.has(prayer) ? prayer : undefined}
              style={{ background: props.marks.prayers.has(prayer) ? SKY[prayer].line : undefined }}
            />
          )}
        </For>
      </span>
      <Show when={props.marks.fasting}>
        <span data-mark="fasting">
          <Moon class="absolute top-0.5 right-0.5 size-3" />
        </span>
      </Show>
    </span>
  )
}
