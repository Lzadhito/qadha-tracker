import { createMemo, createSignal, For, Show } from "solid-js"
import { format } from "date-fns"
import { Moon, SKY } from "~/components/prayer/sky"
import { MonthGrid } from "~/components/ui/calendar"
import { formatFullDate } from "~/lib/format"
import { t } from "~/lib/i18n"
import { markDays, type Mark } from "~/lib/month-qadha"
import { useMonthQadha } from "~/lib/queries/use-month-qadha"
import { wibDateKey } from "~/lib/wib"
import { DayEntriesSheet } from "./DayEntriesSheet"

// More than two rows of five are quicker to read as a number.
const MAX_DOTS = 10

// Month view with, for each day, a dot per prayer made up and a moon per fast. Tapping a marked day
// lists what was done.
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
    const count = marks().get(format(date, "yyyy-MM-dd"))?.length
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
            {(dayMarks) => <DayDots marks={dayMarks()} />}
          </Show>
        )}
      />
      <DayEntriesSheet open={open()} dayKey={day()} entries={days().get(day()) ?? []} onOpenChange={setOpen} />
    </>
  )
}

// The dots take the colour of their prayer and come in prayer order, five to a row.
function DayDots(props: { marks: Mark[] }) {
  return (
    <span
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 bottom-0 flex h-6 items-center justify-center"
    >
      <Show
        when={props.marks.length <= MAX_DOTS}
        fallback={
          <span data-mark="count" class="text-[13px] leading-none font-bold text-primary">
            {props.marks.length}
          </span>
        }
      >
        <span class="flex w-[38px] flex-wrap justify-center gap-0.5">
          <For each={props.marks}>
            {(mark) => (
              <span
                data-mark={mark}
                class="size-1.5 rounded-full"
                style={{ background: mark === "fasting" ? undefined : SKY[mark].line }}
              >
                {mark === "fasting" && <Moon class="-m-px size-2" />}
              </span>
            )}
          </For>
        </span>
      </Show>
    </span>
  )
}
