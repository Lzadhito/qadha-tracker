import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Flame, type LucideIcon } from "lucide-react"

interface HabitSectionProps {
  icon: LucideIcon
  title: string
  // consecutive days done; hidden while 0
  streak?: number
  children: ReactNode
}

export function HabitSection({
  icon: Icon,
  title,
  streak = 0,
  children,
}: HabitSectionProps) {
  const { t } = useTranslation()
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="h-4 w-4 text-primary" aria-hidden />
          {title}
        </h2>
        {streak > 0 && (
          <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
            <Flame className="h-3.5 w-3.5" aria-hidden />
            {t("habits.streak", { count: streak })}
          </span>
        )}
      </div>
      {children}
    </section>
  )
}
