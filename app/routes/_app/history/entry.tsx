import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { useNavigate, useParams } from "@solidjs/router"
import { Amount, entryTitle } from "~/components/history/HistoryRow"
import { Page } from "~/components/screens"
import { ConfirmButton } from "~/components/ui/confirm-dialog"
import { Skeleton } from "~/components/ui/surface"
import { formatLedgerDate } from "~/lib/format"
import { t } from "~/lib/i18n"
import { deleteEntry, useHistoryEntry } from "~/lib/queries/use-history"

function Row(props: { label: string; children: JSX.Element }) {
  return (
    <div class="flex items-center justify-between gap-4 py-3">
      <dt class="text-muted-foreground">{props.label}</dt>
      <dd class="text-right font-medium">{props.children}</dd>
    </div>
  )
}

export default function HistoryEntry() {
  const params = useParams()
  const navigate = useNavigate()

  // "prayer-<id>" or "fasting-<id>"
  const key = () => {
    const [, obligation, id] = params.entryId?.match(/^(prayer|fasting)-(.+)$/) ?? []
    return id ? { id, obligation: obligation as "prayer" | "fasting" } : null
  }
  const entry = useHistoryEntry(key)

  const remove = async () => {
    const target = key()
    if (target && (await deleteEntry(target))) navigate("/history")
  }

  return (
    <Page title={t("history.entryDetail")} back="/history">
      <Show when={!entry().isLoading} fallback={<Skeleton class="h-36" />}>
        <Show when={entry().data} fallback={<p>{t("common.loadFailed")}</p>}>
          {(data) => (
            <>
              <dl class="divide-y divide-border">
                <Row label={t("history.type")}>{entryTitle(data())}</Row>
                <Row label={t("history.amount")}>
                  <Amount value={data().amount} />
                </Row>
                <Row label={t("history.loggedAt")}>{formatLedgerDate(data().logged_at)}</Row>
                <Show when={data().fasted_on}>{(day) => <Row label={t("history.fastedOn")}>{day()}</Row>}</Show>
              </dl>
              <ConfirmButton
                label={t("history.deleteEntry")}
                title={t("history.deleteConfirm")}
                description={t("history.deleteDescription")}
                confirmLabel={t("common.delete")}
                onConfirm={remove}
              />
            </>
          )}
        </Show>
      </Show>
    </Page>
  )
}
