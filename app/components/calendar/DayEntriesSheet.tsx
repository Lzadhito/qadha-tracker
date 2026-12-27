import { For } from "solid-js"
import { HistoryRow } from "~/components/history/HistoryRow"
import { Sheet } from "~/components/ui/sheet"
import { formatTodayDate } from "~/lib/format"
import type { QadhaEntry } from "~/lib/month-qadha"
import { wibNoonIso } from "~/lib/wib"

// The qadha done on one calendar day, in the same row format as History.
export function DayEntriesSheet(props: {
  open: boolean
  dayKey: string
  entries: QadhaEntry[]
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={formatTodayDate(new Date(wibNoonIso(props.dayKey)))}
    >
      <div class="divide-y divide-border">
        <For each={props.entries}>{(entry) => <HistoryRow entry={entry} />}</For>
      </div>
    </Sheet>
  )
}
