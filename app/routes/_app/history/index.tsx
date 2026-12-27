import { createEffect, createMemo, createSignal, For, Repeat, Show } from "solid-js"
import { HistoryRow } from "~/components/history/HistoryRow"
import { Page } from "~/components/screens"
import { Skeleton } from "~/components/ui/surface"
import { TabsList, TabsRoot } from "~/components/ui/tabs"
import { t } from "~/lib/i18n"
import { useHistory, type EntryType, type ObligationType } from "~/lib/queries/use-history"

function Placeholders(props: { count: number }) {
  return (
    <div class="space-y-2 py-2">
      <Repeat count={props.count}>{() => <Skeleton class="h-14" />}</Repeat>
    </div>
  )
}

export default function History() {
  const [obligation, setObligation] = createSignal<ObligationType>("all")
  const [entryType, setEntryType] = createSignal<EntryType>("all")
  const history = useHistory(obligation, entryType)
  const entries = createMemo(() => history().data?.pages.flat() ?? [])

  // Loads the next page when the end of the list comes into view. Observing again after every page
  // covers a page too short to push the end out of view.
  const [end, setEnd] = createSignal<HTMLDivElement>()
  createEffect(
    () => [end(), history().hasNextPage, entries().length] as const,
    ([element, hasNextPage]) => {
      if (!element || !hasNextPage) return
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) history().fetchNextPage()
      })
      observer.observe(element)
      return () => observer.disconnect()
    }
  )

  return (
    <Page title={t("history.title")} back="/log">
      <div class="space-y-3">
        <TabsRoot value={obligation()} onChange={(value) => setObligation(value as ObligationType)}>
          <TabsList tabs={(["all", "prayer", "fasting"] as const).map((v) => ({ value: v, label: t(`history.${v}`) }))} />
        </TabsRoot>
        <TabsRoot value={entryType()} onChange={(value) => setEntryType(value as EntryType)}>
          <TabsList
            tabs={(["all", "qadha", "miss", "adjustment"] as const).map((v) => ({ value: v, label: t(`history.${v}`) }))}
          />
        </TabsRoot>
      </div>
      <Show when={!history().isLoading} fallback={<Placeholders count={8} />}>
        <div class="divide-y divide-border">
          <For each={entries()} fallback={<p class="py-8 text-center text-muted-foreground">{t("history.empty")}</p>}>
            {(entry) => <HistoryRow entry={entry} />}
          </For>
        </div>
      </Show>
      <Show when={history().isFetchingNextPage}>
        <Placeholders count={2} />
      </Show>
      <div ref={setEnd} class="h-4" />
    </Page>
  )
}
