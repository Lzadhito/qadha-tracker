import { For, Match, Show, Switch } from "solid-js"
import { ExternalLink, Plus } from "@lucide/solid"
import { focusRing, TINTS } from "~/components/habits/parts"
import { holdsMine, LINKS } from "~/lib/habit-links"
import { linkOf, useHabitStore, type HabitLink } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { readStoredSession } from "~/lib/supabase"
import { cn } from "~/lib/utils"

const FILLS: Record<HabitLink, string> = { workout: TINTS[4].fill, nafahat: TINTS[1].fill }

const card = cn("flex w-full items-center gap-3 rounded-[18px] p-3 text-left transition-[scale] active:scale-[0.98]", focusRing)

// Side Quest and Nafahat, each until the user has its habit. With `onPick` a card is a habit to
// add and is named after it; without, it is the app itself and opens it.
export function AppCards(props: { title: string; class?: string; onPick?: (link: HabitLink) => void }) {
  const store = useHabitStore()
  const uid = readStoredSession()?.user.id ?? ""
  const left = () =>
    (Object.keys(LINKS) as HabitLink[]).filter(
      (link) => !store().habits.some((habit) => linkOf(habit) === link && holdsMine(habit, uid))
    )

  const Body = (body: { link: HabitLink; title: string; text: string }) => (
    <>
      <img src={LINKS[body.link].icon} alt="" class="size-12 shrink-0 rounded-xl" />
      <span class="min-w-0 flex-1">
        <b class="block text-[17px]">{body.title}</b>
        <span class="block text-sm leading-snug">{body.text}</span>
      </span>
    </>
  )

  return (
    <Show when={left().length > 0}>
      <section aria-label={props.title} class={props.class}>
        <h2 class="mb-3 text-lg font-bold">{props.title}</h2>
        <div class="grid gap-3">
          <For each={left()}>
            {(link) => (
              <Switch>
                <Match when={props.onPick}>
                  <button
                    type="button"
                    onClick={() => props.onPick?.(link)}
                    class={cn(card, "cursor-pointer")}
                    style={{ background: FILLS[link] }}
                  >
                    <Body link={link} title={t(`habits.apps.${link}.habit`)} text={t(`habits.apps.${link}.habitText`)} />
                    <Plus class="size-5 shrink-0" stroke-width={2.8} aria-hidden="true" />
                  </button>
                </Match>
                <Match when={!props.onPick}>
                  <a href={LINKS[link].start} target="_blank" rel="noopener" class={card} style={{ background: FILLS[link] }}>
                    <Body link={link} title={LINKS[link].app} text={t(`habits.apps.${link}.appText`)} />
                    <ExternalLink class="size-5 shrink-0" aria-hidden="true" />
                  </a>
                </Match>
              </Switch>
            )}
          </For>
        </div>
      </section>
    </Show>
  )
}
