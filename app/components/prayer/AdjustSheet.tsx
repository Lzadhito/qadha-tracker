import { createSignal, For } from "solid-js"
import { toast } from "solid-sonner"
import { Button } from "~/components/ui/button"
import { Field, Input } from "~/components/ui/field"
import { Sheet } from "~/components/ui/sheet"
import { t } from "~/lib/i18n"
import { adjustFasting, adjustPrayers } from "~/lib/log-actions"
import { PRAYERS, type Prayer, type PrayerRemaining } from "~/lib/queries/use-remaining"

interface Counts {
  prayers: PrayerRemaining[]
  fasting: number
}

export function AdjustSheet(props: Counts & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange} title={t("adjust.title")}>
      <AdjustForm prayers={props.prayers} fasting={props.fasting} onDone={() => props.onOpenChange(false)} />
    </Sheet>
  )
}

function AdjustForm(props: Counts & { onDone: () => void }) {
  const current = (prayer: Prayer) => props.prayers.find((r) => r.prayer === prayer)?.displayRemaining ?? 0
  // Filled in again when the counts change, for example after adding days below.
  const [exact, setExact] = createSignal(
    () => Object.fromEntries(PRAYERS.map((p) => [p, String(current(p))])) as Record<Prayer, string>
  )
  const [fasting, setFasting] = createSignal(() => String(props.fasting))
  const [addDays, setAddDays] = createSignal("")

  const add = () => {
    adjustPrayers(PRAYERS.map((prayer) => ({ prayer, delta: Number(addDays()) })))
    toast.success(t("adjust.saved"))
    setAddDays("")
  }

  const save = () => {
    const changes = PRAYERS.map((prayer) => ({ prayer, delta: (Number(exact()[prayer]) || 0) - current(prayer) }))
    const fastingDelta = (Number(fasting()) || 0) - props.fasting
    if (fastingDelta !== 0 || changes.some((c) => c.delta !== 0)) {
      adjustPrayers(changes)
      adjustFasting(fastingDelta)
      toast.success(t("adjust.saved"))
    }
    props.onDone()
  }

  return (
    <>
      <p class="text-sm text-muted-foreground">{t("adjust.desc")}</p>

      <section class="space-y-2">
        <Field label={t("adjust.addToAll")}>
          {(id) => (
            <div class="flex items-center gap-3">
              <Input
                id={id}
                type="number"
                min={0}
                value={addDays()}
                onInput={(e) => setAddDays(e.currentTarget.value)}
                placeholder="0"
                class="w-28"
              />
              <span class="text-sm">{t("adjust.days")}</span>
              <Button variant="secondary" onClick={add} disabled={!(Number(addDays()) > 0)}>
                {t("adjust.add")}
              </Button>
            </div>
          )}
        </Field>
        <p class="text-sm text-muted-foreground">{t("adjust.addToAllDesc")}</p>
      </section>

      <section class="space-y-2 border-t border-border pt-4">
        <h3 class="font-bold">{t("adjust.setExact")}</h3>
        <For each={PRAYERS}>
          {(prayer) => (
            <Field inline label={t(`prayers.${prayer}`)}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={0}
                  value={exact()[prayer]}
                  onInput={(e) => setExact({ ...exact(), [prayer]: e.currentTarget.value })}
                  class="w-28"
                />
              )}
            </Field>
          )}
        </For>
      </section>

      <section class="space-y-2 border-t border-border pt-4">
        <h3 class="font-bold">{t("adjust.fasting")}</h3>
        <Field inline label={t("adjust.daysRemaining")}>
          {(id) => (
            <Input
              id={id}
              type="number"
              min={0}
              value={fasting()}
              onInput={(e) => setFasting(e.currentTarget.value)}
              class="w-28"
            />
          )}
        </Field>
      </section>

      <Button class="w-full" onClick={save}>
        {t("adjust.saveAdjustments")}
      </Button>
    </>
  )
}
