import { For } from "solid-js"
import { Plus } from "@lucide/solid"
import { locale, t } from "~/lib/i18n"
import { cn } from "~/lib/utils"
import { MONDAY_FIRST, weekdayName } from "~/lib/weekdays"
import { focusRing, TINTS } from "./parts"

// Same colour for the same place in the list, starting with pink as in the design.
const tint = (order: number) => TINTS[[2, 0, 1, 3, 4][order % 5]].fill

// A week with one line per day: write the chore, or leave the day off.
export function ChoreEditor(props: { chores: Record<number, string>; onChange: (chores: Record<number, string>) => void }) {
  const written = (day: number) => !!props.chores[day]?.trim()
  const order = (day: number) => MONDAY_FIRST.filter(written).indexOf(day)
  return (
    <ul>
      <For each={MONDAY_FIRST}>
        {(day) => {
          let input!: HTMLInputElement
          return (
            <li class="flex h-[58px] items-center gap-2 border-t first:border-t-0">
              <span aria-hidden="true" class={cn("shrink-0 font-bold", locale() === "id" ? "w-[68px]" : "w-[86px]")}>
                {weekdayName(day)}
              </span>
              <input
                ref={input}
                aria-label={t("habits.choreFor", { day: weekdayName(day) })}
                placeholder={t("habits.dayOff")}
                maxlength="60"
                value={props.chores[day] ?? ""}
                onInput={(e) => props.onChange({ ...props.chores, [day]: e.currentTarget.value })}
                style={{ background: written(day) ? tint(order(day)) : undefined }}
                class="h-[42px] min-w-0 flex-1 rounded-[14px] border-2 border-transparent bg-transparent px-3 text-base font-semibold transition-colors outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-primary"
              />
              <button
                type="button"
                aria-label={t("habits.addChore", { day: weekdayName(day) })}
                onClick={() => input.focus()}
                class={cn("-mr-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-secondary-foreground", focusRing)}
              >
                <Plus class="size-5" stroke-width={2.8} />
              </button>
            </li>
          )
        }}
      </For>
    </ul>
  )
}
