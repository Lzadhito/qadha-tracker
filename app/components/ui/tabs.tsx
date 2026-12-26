import { For } from "solid-js"
import * as Tabs from "@kobalte/core/tabs"

export { Root as TabsRoot, Content as TabsContent } from "@kobalte/core/tabs"

export function TabsList(props: { label?: string; tabs: readonly { value: string; label: string }[] }) {
  return (
    <Tabs.List aria-label={props.label} class="flex w-full rounded-lg bg-muted p-1">
      <For each={props.tabs} keyed={(tab) => tab.value}>
        {(tab) => (
          <Tabs.Trigger
            value={tab().value}
            class="h-9 flex-1 cursor-pointer rounded-md px-1 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[selected]:bg-background data-[selected]:font-semibold data-[selected]:text-secondary-foreground data-[selected]:shadow-sm"
          >
            {tab().label}
          </Tabs.Trigger>
        )}
      </For>
    </Tabs.List>
  )
}
