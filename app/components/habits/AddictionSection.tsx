import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Plus, RotateCcw, ShieldCheck, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { daysFree, insertAt, relapse, type Addiction } from "~/lib/habits"
import { updateHabits } from "~/lib/habits-store"
import { HabitSection } from "./HabitSection"

interface AddictionSectionProps {
  addictions: Addiction[]
  today: string
}

export function AddictionSection({ addictions, today }: AddictionSectionProps) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [since, setSince] = useState(today)

  const openForm = () => {
    setName("")
    setSince(today)
    setAdding(true)
  }

  const add = () => {
    const addiction: Addiction = {
      id: crypto.randomUUID(),
      name: name.trim(),
      since: since && since <= today ? since : today,
      best: 0,
    }
    updateHabits((h) => ({ ...h, addictions: [...h.addictions, addiction] }))
    setAdding(false)
  }

  const restart = (addiction: Addiction) => {
    const replace = (next: Addiction) =>
      updateHabits((h) => ({
        ...h,
        addictions: h.addictions.map((a) => (a.id === next.id ? next : a)),
      }))
    replace(relapse(addiction, today))
    toast(t("habits.addiction.restarted", { name: addiction.name }), {
      action: { label: t("common.undo"), onClick: () => replace(addiction) },
    })
  }

  const remove = (addiction: Addiction, index: number) => {
    updateHabits((h) => ({
      ...h,
      addictions: h.addictions.filter((a) => a.id !== addiction.id),
    }))
    toast(t("habits.removed", { name: addiction.name }), {
      action: {
        label: t("common.undo"),
        onClick: () =>
          updateHabits((h) => ({
            ...h,
            addictions: insertAt(h.addictions, index, addiction),
          })),
      },
    })
  }

  return (
    <HabitSection icon={ShieldCheck} title={t("habits.addiction.title")}>
      {addictions.length === 0 && !adding && (
        <p className="text-sm text-muted-foreground">
          {t("habits.addiction.empty")}
        </p>
      )}

      {addictions.length > 0 && (
        <ul className="divide-y divide-border">
          {addictions.map((addiction, index) => {
            const days = daysFree(addiction, today)
            return (
              <li
                key={addiction.id}
                className="flex items-center gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {addiction.name}
                  </p>
                  <p className="text-2xl font-bold text-primary">
                    {t("duration.day", { count: days })}
                  </p>
                  {addiction.best > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t("habits.addiction.best", {
                        duration: t("duration.day", {
                          count: Math.max(addiction.best, days),
                        }),
                      })}
                    </p>
                  )}
                </div>
                <Button
                  variant="outline"
                  className="h-11"
                  onClick={() => restart(addiction)}
                >
                  <RotateCcw className="h-4 w-4" />
                  {t("habits.addiction.relapse")}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-11 w-11 text-muted-foreground"
                  onClick={() => remove(addiction, index)}
                  aria-label={t("habits.remove", { name: addiction.name })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {adding ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) add()
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="addiction-name">{t("habits.addiction.name")}</Label>
            <Input
              id="addiction-name"
              autoFocus
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("habits.addiction.namePlaceholder")}
              className="h-11"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="addiction-since">
              {t("habits.addiction.since")}
            </Label>
            <Input
              id="addiction-since"
              type="date"
              max={today}
              value={since}
              onChange={(e) => setSince(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1"
              onClick={() => setAdding(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              className="h-11 flex-1"
              disabled={!name.trim()}
            >
              {t("common.save")}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="h-11 w-full" onClick={openForm}>
          <Plus className="h-4 w-4" />
          {t("habits.addiction.add")}
        </Button>
      )}
    </HabitSection>
  )
}
