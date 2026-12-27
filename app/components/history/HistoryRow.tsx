import { Show } from "solid-js"
import { t } from "~/lib/i18n"
import { formatLedgerDate } from "~/lib/format"
import type { HistoryEntry } from "~/lib/queries/use-history"

const prayerName = (prayer: string) => t(`prayers.${prayer}`, { defaultValue: prayer })

export function entryTitle(entry: HistoryEntry): string {
  const what = entry.obligation === "prayer" ? prayerName(entry.prayer ?? "") : t("history.fastingType")
  return `${what} — ${t(`history.${entry.entry_type}`, { defaultValue: entry.entry_type })}`
}

export function Amount(props: { value: number }) {
  return (
    <span class={["font-semibold tabular-nums", { "text-primary": props.value < 0 }]}>
      {props.value > 0 ? "+" : ""}
      {props.value}
    </span>
  )
}

// One ledger entry as a tappable row. Shared by the History list and the calendar's day sheet.
export function HistoryRow(props: { entry: HistoryEntry }) {
  return (
    <a
      href={`/history/${props.entry.obligation}-${props.entry.id}`}
      class="flex items-center justify-between gap-3 py-3 outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div>
        <p class="font-semibold">{entryTitle(props.entry)}</p>
        <p class="text-sm text-muted-foreground">
          {formatLedgerDate(props.entry.logged_at)}
          <Show when={props.entry.anchor}>
            {(anchor) => ` · ${t("history.afterAnchor", { anchor: prayerName(anchor()) })}`}
          </Show>
        </p>
      </div>
      <Amount value={props.entry.amount} />
    </a>
  )
}
