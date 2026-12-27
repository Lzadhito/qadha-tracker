import { createSignal, Show } from "solid-js"
import { format } from "date-fns"
import { Button } from "~/components/ui/button"
import { DayPicker } from "~/components/ui/calendar"
import { Field, Input } from "~/components/ui/field"
import { Sheet } from "~/components/ui/sheet"
import { t } from "~/lib/i18n"
import { logFasting } from "~/lib/log-actions"

function at(date: Date, time: string): string {
  const [h, m] = time.split(":").map(Number)
  const d = new Date(date)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

// Lazy-loaded (calendar + dialog).
export function FastingLogSheet(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange} title={t("fastingCard.whenFast")}>
      <FastingForm onDone={() => props.onOpenChange(false)} />
    </Sheet>
  )
}

// Mounted only while the sheet is open, so every opening starts blank.
function FastingForm(props: { onDone: () => void }) {
  const [date, setDate] = createSignal<Date | null>(null)
  const [time, setTime] = createSignal("12:00")

  const log = (loggedAt?: string) => {
    logFasting(loggedAt)
    props.onDone()
  }

  return (
    <>
      <Button class="w-full" onClick={() => log()}>
        {t("common.rightNow")}
      </Button>
      <p class="text-center text-sm text-muted-foreground">{t("fastingCard.orChooseDateTime")}</p>
      <DayPicker
        value={date()}
        onChange={(day) => {
          setDate(day)
          setTime(format(new Date(), "HH:mm"))
        }}
      />
      <Show when={date()}>
        <Field label={t("fastingCard.time")}>
          {(id) => (
            <Input id={id} type="time" value={time()} onInput={(e) => setTime(e.currentTarget.value)} />
          )}
        </Field>
      </Show>
      <Button
        variant="outline"
        class="w-full"
        disabled={!date() || !time()}
        onClick={() => log(at(date()!, time()))}
      >
        {date()
          ? t("fastingCard.logForAt", { date: format(date()!, "d MMM yyyy"), time: time() })
          : t("fastingCard.selectDateAbove")}
      </Button>
    </>
  )
}
