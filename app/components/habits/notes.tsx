import { createSignal, For, Show } from "solid-js"
import { X } from "@lucide/solid"
import { Button } from "~/components/ui/button"
import { cheerKey, type Cheer, type HabitStore } from "~/lib/habits"
import type { Habit } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"
import { Avatar, focusRing, peopleOf } from "./parts"

// Notes earned but not read yet, one per page: swipe, or tap a dot where there is nothing to swipe.
export function NoteCards(props: { habits: Habit[]; onRead: (habit: Habit) => void }) {
  let track!: HTMLDivElement
  const [page, setPage] = createSignal(0)
  // Reading the last card leaves one page fewer before the scroll position catches up.
  const current = () => Math.min(page(), props.habits.length - 1)

  return (
    <div>
      <div
        ref={track}
        class="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        onScroll={() => setPage(Math.round(track.scrollLeft / (track.clientWidth + 12)))}
      >
        <For each={props.habits}>
          {(habit) => (
            <section class="flex w-full shrink-0 snap-center snap-always flex-col items-start rounded-[18px] bg-[#FFEDB3] px-4 pt-3 pb-4">
              <h2 class="font-bold break-words">{t("habits.noteEarned", { name: habit.name })}</h2>
              <p class="text-sm">{t("habits.noteFromYou")}</p>
              <p class="mt-2 mb-3 text-[17px] break-words whitespace-pre-line">{habit.note}</p>
              <Button variant="secondary" class="mt-auto bg-white [--edge:#E3BE57]" onClick={() => props.onRead(habit)}>
                {t("habits.noteRead")}
              </Button>
            </section>
          )}
        </For>
      </div>
      <Show when={props.habits.length > 1}>
        <div class="flex flex-wrap justify-center">
          <For each={props.habits.map((_, i) => i)}>
            {(i) => (
              <button
                type="button"
                aria-label={t("habits.notePage", { n: i + 1, total: props.habits.length })}
                aria-current={current() === i ? "true" : undefined}
                onClick={() => track.scrollTo({ left: i * (track.clientWidth + 12), behavior: "smooth" })}
                class={cn("grid h-8 w-7 cursor-pointer place-items-center rounded-md", focusRing)}
              >
                <i class={cn("size-2 rounded-full transition-colors", current() === i ? "bg-[#4DB872]" : "bg-[#C9DCCF]")} />
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  )
}

const SEEN_KEY = "qadha:cheers-seen"

function readSeen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]
  } catch {
    return []
  }
}

// Cheers this user got since yesterday, until closed.
export function CheerCards(props: { store: HabitStore; me?: string }) {
  const [seen, setSeen] = createSignal(readSeen())
  const cheers = () =>
    (props.store.cheers ?? []).flatMap((cheer) => {
      const habit = props.store.habits.find((h) => h.id === cheer.habitId)
      const group = props.store.groups?.find((g) => g.id === habit?.groupId)
      const from = peopleOf(group, props.me).find((p) => p.id === cheer.from)
      return cheer.to === props.me && habit && from && !seen().includes(cheerKey(cheer)) ? [{ cheer, habit, from }] : []
    })
  const close = (cheer: Cheer) => {
    // Only the ones still around are worth remembering
    const kept = new Set((props.store.cheers ?? []).map(cheerKey))
    const next = [...readSeen().filter((key) => kept.has(key)), cheerKey(cheer)]
    localStorage.setItem(SEEN_KEY, JSON.stringify(next))
    setSeen(next)
  }
  return (
    <For each={cheers()} keyed={(c) => cheerKey(c.cheer)}>
      {(item) => (
        <section class="flex items-center gap-2.5 rounded-[18px] bg-[#D3F1D6] py-2 pr-1.5 pl-3.5">
          <span class="rounded-full ring-2 ring-white">
            <Avatar person={item().from} />
          </span>
          <p class="min-w-0 flex-1 break-words">
            {t("habits.cheered", { name: item().from.label, habit: item().habit.name })} <span aria-hidden="true">🌱</span>
          </p>
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={() => close(item().cheer)}
            class={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg", focusRing)}
          >
            <X class="size-4" />
          </button>
        </section>
      )}
    </For>
  )
}
