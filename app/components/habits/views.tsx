import type { JSX } from "@solidjs/web"
import { For, Show } from "solid-js"
import { ExternalLink } from "@lucide/solid"
import { SKY } from "~/components/prayer/sky"
import { LINKS } from "~/lib/habit-links"
import { amountOf, choreOn, fullValue, isDone, isItemDone, itemBits, linkOf, toggleItem, useHabitStore, type Habit } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { PRAYERS } from "~/lib/queries/use-remaining"
import { cn } from "~/lib/utils"
import { SunMark } from "./art"
import { focusRing, Stepper, TickButton, type Tint } from "./parts"

// How one habit looks for one day. The Habit page and the "It will look like this" preview both use
// these, so the preview is the real thing.

interface HabitDay {
  habit: Habit
  value: number
  onChange: (value: number) => void
}

// Opens the habit's details; plain text where there is nothing to open (the preview).
export function HabitName(props: { name: string; onOpen?: () => void; class?: string }) {
  return (
    <h2 class={cn("min-w-0 text-lg leading-tight font-bold break-words", props.class)}>
      <Show when={props.onOpen} fallback={props.name}>
        {(open) => (
          <button
            type="button"
            onClick={() => open()()}
            class={cn("relative cursor-pointer rounded-md text-left after:absolute after:-inset-x-1 after:-inset-y-2.5", focusRing)}
          >
            {props.name}
          </button>
        )}
      </Show>
    </h2>
  )
}

export function CountLine(props: { habit: Habit; value: number }) {
  return (
    <p class="text-sm">
      <span class="text-[34px] leading-tight font-bold tabular-nums">{props.value}</span>{" "}
      {t("habits.of", { target: props.habit.target ?? 1, unit: props.habit.unit ?? "" })}
    </p>
  )
}

// One tap adds a sensible part of the target: 1 page of 2, 5 minutes of 20.
export function stepFor(target: number): number {
  return target >= 100 ? 10 : target >= 20 ? 5 : 1
}

export function CountCard(props: HabitDay & { tint: Tint; wide?: boolean; onOpen?: () => void; class?: string; note?: JSX.Element }) {
  return (
    <div class={cn("px-3.5 pt-3 pb-4", props.class)} style={{ background: props.tint.fill }}>
      <HabitName name={props.habit.name} onOpen={props.onOpen} class="text-base" />
      {props.note}
      <div class={props.wide ? "mt-0.5 flex items-center justify-between gap-3" : "mt-0.5 space-y-1.5"}>
        <CountLine habit={props.habit} value={props.value} />
        <Stepper
          name={props.habit.name}
          value={props.value}
          step={stepFor(props.habit.target ?? 1)}
          edge={props.tint.edge}
          onChange={props.onChange}
        />
      </div>
    </div>
  )
}

// Spread over the day, so a pair is dawn and dusk and five are the five prayers.
function sunFor(index: number, count: number) {
  return PRAYERS[count <= 5 ? Math.round((index * 4) / Math.max(1, count - 1)) - (count === 2 && index === 1 ? 1 : 0) : index % 5]
}

export function ItemTiles(props: HabitDay & { onOpen?: () => void; note?: JSX.Element }) {
  const items = () => props.habit.items ?? []
  const amount = () => amountOf(props.habit, props.value)
  const columns = () => (items().length <= 5 ? items().length : items().length <= 8 ? 4 : 5)
  const last = () => items().length - 1
  return (
    <section>
      <div class="flex items-baseline justify-between gap-3">
        <HabitName name={props.habit.name} onOpen={props.onOpen} />
        <p class="shrink-0 font-bold">{t("habits.outOf", amount())}</p>
      </div>
      {props.note}
      <div class="mt-2 grid gap-1" style={{ "grid-template-columns": `repeat(${columns()}, minmax(0, 1fr))` }}>
        <For each={items()}>
          {(item, index) => {
            const bit = () => itemBits(props.habit)[index()]
            const done = () => isItemDone(props.value, bit())
            const prayer = () => sunFor(index(), items().length)
            const row = () => Math.floor(index() / columns())
            const column = () => index() % columns()
            const lastRow = () => Math.floor(last() / columns())
            return (
              <button
                type="button"
                aria-pressed={done() ? "true" : "false"}
                onClick={() => props.onChange(toggleItem(props.value, bit()))}
                style={{ background: done() ? SKY[prayer()].band : undefined }}
                class={cn(
                  "flex h-[78px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[6px] bg-muted px-0.5 text-sm font-semibold transition-[background-color,scale] active:scale-95 focus-visible:z-10",
                  row() === 0 && column() === 0 && "rounded-tl-[18px]",
                  row() === 0 && (column() === columns() - 1 || index() === last()) && "rounded-tr-[18px]",
                  row() === lastRow() && column() === 0 && "rounded-bl-[18px]",
                  index() === last() && "rounded-br-[18px]",
                  focusRing
                )}
              >
                <SunMark prayer={prayer()} done={done()} class="h-[38px] w-9" />
                <span class="max-w-full truncate">{item}</span>
              </button>
            )
          }}
        </For>
      </div>
    </section>
  )
}

export function CheckRow(props: HabitDay & { onOpen?: () => void; note?: JSX.Element }) {
  const store = useHabitStore()
  const link = () => {
    const key = linkOf(props.habit)
    return key && key !== "qadha" ? LINKS[key] : undefined
  }
  // Until its first day is in, Side Quest opens at its sign-in: see `start`.
  const isNew = () => !Object.values(store().logs).some((day) => day[props.habit.id])
  return (
    <div class="flex min-h-12 items-center justify-between gap-3">
      <div class="min-w-0">
        <HabitName name={props.habit.name} onOpen={props.onOpen} />
        {props.note}
        <Show when={link()}>
          {(link) => (
            <span class="flex flex-wrap gap-x-4">
              <For each={link().open}>
                {(open) => (
                  <a
                    href={!open.label && isNew() ? link().start : open.url}
                    target="_blank"
                    rel="noopener"
                    class={cn("relative inline-flex items-center gap-1 rounded-md text-sm font-semibold text-secondary-foreground after:absolute after:-inset-x-1 after:-inset-y-1.5", focusRing)}
                  >
                    {open.label ? t(`habits.activity.${open.label}`) : t("habits.openApp", { app: link().app })}
                    <ExternalLink class="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </For>
            </span>
          )}
        </Show>
      </div>
      <TickButton
        checked={isDone(props.habit, props.value)}
        label={props.habit.name}
        disabled={!!linkOf(props.habit)}
        onChange={(checked) => props.onChange(checked ? fullValue(props.habit) : 0)}
      />
    </div>
  )
}

export function ChoreRow(props: HabitDay & { today: string }) {
  return (
    <div class="flex h-[46px] items-center justify-between gap-3">
      <span class="min-w-0 truncate">{choreOn(props.habit, props.today)}</span>
      <TickButton
        checked={isDone(props.habit, props.value)}
        label={choreOn(props.habit, props.today)}
        onChange={(checked) => props.onChange(checked ? 1 : 0)}
      />
    </div>
  )
}
