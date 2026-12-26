import { Show } from "solid-js"
import { CalendarDays, Undo2 } from "@lucide/solid"
import { toast } from "solid-sonner"
import { Skeleton } from "~/components/ui/surface"
import { logPrayer, undoTodayPrayer } from "~/lib/log-actions"
import { formatDaysLeft } from "~/lib/format"
import { anchorForClock } from "~/lib/anchor"
import { t } from "~/lib/i18n"
import type { Prayer } from "~/lib/queries/use-remaining"
import { SKY, SunButton } from "./sky"

const focusRing = "outline-none focus-visible:ring-[3px] focus-visible:ring-foreground"

export function PrayerBand(props: {
  prayer: Prayer
  // undefined until the first answer: logging still works, only the count waits
  remaining: number | undefined
  // how many of this prayer are logged today
  todayCount: number
  // opens the day sheet for this prayer; a plain tap on the sun logs today without it
  onPickDate: () => void
}) {
  const name = () => t(`prayers.${props.prayer}`)

  const logNow = () => {
    const { prayer } = props
    const anchor = anchorForClock(new Date())
    logPrayer(prayer, undefined, anchor)
    toast(t("prayerCard.loggedAfter", { prayer: name(), anchor: t(`prayers.${anchor}`) }), {
      action: { label: t("common.undo"), onClick: () => undoTodayPrayer(prayer) },
    })
  }

  return (
    <li class="relative flex h-20 items-center overflow-hidden pr-4 pl-5" style={{ background: SKY[props.prayer].band }}>
      <svg
        aria-hidden="true"
        viewBox="0 0 390 80"
        preserveAspectRatio="xMaxYMax slice"
        class="absolute inset-0 size-full"
        fill="none"
      >
        {SKY[props.prayer].scenery()}
      </svg>
      <div class="relative min-w-0 flex-1">
        <div class="flex h-7 items-center gap-0.5">
          <h2 class="text-[23px] font-bold tracking-tight">{name()}</h2>
          <Show when={props.todayCount > 0}>
            <button
              type="button"
              aria-label={t("prayerCard.undoOne", { prayer: name() })}
              onClick={() => undoTodayPrayer(props.prayer)}
              class={["flex h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-[15px] font-bold", focusRing]}
            >
              <span>×{props.todayCount}</span>
              <Undo2 class="size-3.5" stroke-width={2.4} />
            </button>
          </Show>
        </div>
        <Show when={props.remaining !== undefined} fallback={<Skeleton class="mt-1.5 h-3.5 w-32 bg-foreground/10" />}>
          <p class="mt-0.5 text-sm font-medium">
            {formatDaysLeft(props.remaining!, t) ?? t("prayerCard.allPaidOff")}
          </p>
        </Show>
      </div>
      <button
        type="button"
        aria-label={t("prayerCard.pickDateFor", { prayer: name() })}
        onClick={() => props.onPickDate()}
        class={["relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg", focusRing]}
      >
        <CalendarDays class="size-[19px]" />
      </button>
      <div class="relative">
        <SunButton prayer={props.prayer} label={t("prayerCard.log", { prayer: name() })} onClick={logNow} />
      </div>
    </li>
  )
}
