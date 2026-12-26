import { useTranslation } from "react-i18next"
import { addDays, DAILY_HABITS, doneCount, type HabitData } from "~/lib/habits"
import { cn } from "~/lib/utils"

interface DayStripProps {
  days: HabitData["days"]
  today: string
  selected: string
  onSelect: (dateKey: string) => void
}

// The last seven days, each with a bar for how many daily habits were done. Tap one to fill it in.
export function DayStrip({ days, today, selected, onSelect }: DayStripProps) {
  const { t, i18n } = useTranslation()
  const format = (key: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${key}T00:00:00Z`).toLocaleDateString(i18n.language, {
      ...options,
      timeZone: "UTC",
    })

  return (
    <div className="grid grid-cols-7 gap-1">
      {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((key) => {
        const done = doneCount(days[key])
        return (
          <button
            key={key}
            type="button"
            aria-pressed={key === selected}
            aria-label={`${format(key, { weekday: "long", day: "numeric", month: "long" })}, ${t("habits.doneOf", { done, total: DAILY_HABITS.length })}`}
            onClick={() => onSelect(key)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 transition-colors",
              key === selected
                ? "border-primary bg-primary/10"
                : "border-transparent hover:bg-muted"
            )}
          >
            <span className="text-xs text-muted-foreground">
              {format(key, { weekday: "short" })}
            </span>
            <span className="text-sm font-semibold">
              {Number(key.slice(8))}
            </span>
            <span className="h-1 w-6 overflow-hidden rounded-full bg-border">
              <span
                className="block h-full bg-primary"
                style={{ width: `${(done / DAILY_HABITS.length) * 100}%` }}
              />
            </span>
          </button>
        )
      })}
    </div>
  )
}
