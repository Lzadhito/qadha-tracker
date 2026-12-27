import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import * as Kobalte from "@kobalte/core/calendar"
import { ChevronLeft, ChevronRight } from "@lucide/solid"
import { locale, t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

const arrow =
  "grid size-11 cursor-pointer place-items-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"

// A month of days, moving between months. The pickers and the overview below differ only in how a
// day looks and what tapping it does.
export function MonthGrid(props: {
  root: Kobalte.CalendarRootOptions
  dayLabel?: (date: Date) => string
  day: string
  onDayClick?: (date: Date) => void
  // Drawn over the lower part of a day; the day itself stays the button.
  marks?: (date: Date) => JSX.Element
}) {
  return (
    <Kobalte.Root {...props.root} locale={locale()}>
      <Kobalte.Header class="flex items-center justify-between">
        <Kobalte.PrevTrigger aria-label={t("calendar.previous")} class={arrow}>
          <ChevronLeft class="size-5" />
        </Kobalte.PrevTrigger>
        <Kobalte.Heading class="text-lg font-semibold" />
        <Kobalte.NextTrigger aria-label={t("calendar.next")} class={arrow}>
          <ChevronRight class="size-5" />
        </Kobalte.NextTrigger>
      </Kobalte.Header>
      <Kobalte.Body>
        <Kobalte.Grid weekDayFormat="short" class="block w-full">
          <Kobalte.GridHeader class="block">
            <Kobalte.GridHeaderRow class="grid grid-cols-7 pb-1.5">
              {(weekDay) => (
                <Kobalte.GridHeaderCell class="text-[13px] font-normal text-muted-foreground">
                  {weekDay()}
                </Kobalte.GridHeaderCell>
              )}
            </Kobalte.GridHeaderRow>
          </Kobalte.GridHeader>
          <Kobalte.GridBody class="grid gap-y-1.5">
            {(week) => (
              <Kobalte.GridBodyRow weekIndex={week()} class="grid grid-cols-7 gap-x-1">
                {(date) => (
                  <Show when={date()}>
                    {(day) => (
                      <Kobalte.GridBodyCell date={day()} class="relative block p-0">
                        <Kobalte.GridBodyCellTrigger
                          class={cn(
                            "block w-full cursor-pointer rounded-lg text-center text-sm outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                            props.day
                          )}
                          onClick={() => props.onDayClick?.(day())}
                          {...(props.dayLabel ? { "aria-label": props.dayLabel(day()) } : {})}
                        />
                        {props.marks?.(day())}
                      </Kobalte.GridBodyCell>
                    )}
                  </Show>
                )}
              </Kobalte.GridBodyRow>
            )}
          </Kobalte.GridBody>
        </Kobalte.Grid>
      </Kobalte.Body>
    </Kobalte.Root>
  )
}

const pickerDay =
  "py-2 data-[disabled]:cursor-default data-[disabled]:opacity-40 data-[outside-month]:text-muted-foreground data-[selected]:bg-secondary data-[selected]:font-semibold data-[today]:ring-2 data-[today]:ring-primary/50 data-[today]:ring-inset"

// Picks one day up to today.
export function DayPicker(props: { value: Date | null; onChange: (date: Date) => void }) {
  return (
    <MonthGrid
      root={{ selectionMode: "single", value: props.value, onChange: props.onChange, maxValue: new Date() }}
      day={cn(pickerDay, "data-[selected]:bg-primary data-[selected]:text-primary-foreground")}
    />
  )
}

export interface DayRange {
  start: Date
  end: Date
}

// Picks a day, and with a second tap a range, up to today. `onChange` also gets the first tap, as a
// range of one day, so a single day never needs two taps.
export function RangePicker(props: { value: DayRange; onChange: (range: DayRange) => void }) {
  let secondTap = false
  return (
    <MonthGrid
      root={{
        selectionMode: "range",
        value: props.value,
        onChange: (range) => props.onChange(range),
        maxValue: new Date(),
      }}
      day={cn(
        pickerDay,
        "data-[selection-end]:bg-primary data-[selection-end]:text-primary-foreground data-[selection-start]:bg-primary data-[selection-start]:text-primary-foreground"
      )}
      onDayClick={(day) => {
        if (!secondTap && day <= new Date()) props.onChange({ start: day, end: day })
        secondTap = !secondTap
      }}
    />
  )
}
