import { Show } from "solid-js"
import { Moon } from "~/components/prayer/sky"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/surface"
import { t } from "~/lib/i18n"

export function FastingCard(props: {
  // undefined until the first answer: logging still works, only the count waits
  remaining: number | undefined
  onLog: () => void
}) {
  const paidOff = () => props.remaining !== undefined && props.remaining <= 0
  return (
    <section class="mx-5 flex min-h-[72px] items-center justify-between gap-3 border-b border-border">
      <div>
        <h2 class="text-xl font-bold">{t("fastingCard.label")}</h2>
        <Show when={props.remaining !== undefined} fallback={<Skeleton class="mt-1 h-3.5 w-28" />}>
          <p class="text-sm text-muted-foreground">
            {paidOff() ? t("fastingCard.done") : t("fastingCard.daysRemaining", { count: props.remaining })}
          </p>
        </Show>
      </div>
      <Show when={!paidOff()}>
        <Button variant="secondary" onClick={() => props.onLog()}>
          <Moon class="size-[18px]" />
          {t("fastingCard.log1Fast")}
        </Button>
      </Show>
    </section>
  )
}
