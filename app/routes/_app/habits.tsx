import { useState } from "react"
import { useTranslation } from "react-i18next"
import { BookOpen, BookOpenText, Clock, ListChecks } from "lucide-react"
import { toast } from "sonner"
import { AddictionSection } from "~/components/habits/AddictionSection"
import { DayStrip } from "~/components/habits/DayStrip"
import { HabitSection } from "~/components/habits/HabitSection"
import { HouseSection } from "~/components/habits/HouseSection"
import { PageCounter } from "~/components/habits/PageCounter"
import { ToggleChip } from "~/components/habits/ToggleChip"
import { requireOnboarded } from "~/lib/guards"
import { EMPTY_DAY, streak, toggle, type HabitDay } from "~/lib/habits"
import { updateDay, useHabits, useToday } from "~/lib/habits-store"
import { PRAYERS } from "~/lib/queries/use-remaining"

export async function clientLoader() {
  return requireOnboarded()
}

export default function Habits() {
  const { t } = useTranslation()
  const { addictions, rooms, days } = useHabits()
  const today = useToday()
  // null follows today, also when the day rolls over while the page is open
  const [picked, setPicked] = useState<string | null>(null)
  const selected = picked ?? today
  const day = days[selected] ?? EMPTY_DAY

  const save = (patch: Partial<HabitDay>) => {
    if (!updateDay(selected, patch)) toast.error(t("habits.saveFailed"))
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold">
          <ListChecks className="h-6 w-6 text-primary" aria-hidden />
          {t("habits.title")}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("habits.onDevice")}
        </p>
      </div>

      <AddictionSection addictions={addictions} today={today} />

      <DayStrip
        days={days}
        today={today}
        selected={selected}
        onSelect={(key) => setPicked(key === today ? null : key)}
      />

      <HabitSection
        icon={Clock}
        title={t("habits.prayer.title")}
        streak={streak(days, "prayer", today)}
      >
        <div className="grid grid-cols-6 gap-2">
          {PRAYERS.map((prayer, i) => (
            <ToggleChip
              key={prayer}
              className={i < 3 ? "col-span-2" : "col-span-3"}
              pressed={day.prayers.includes(prayer)}
              onClick={() => save({ prayers: toggle(day.prayers, prayer) })}
            >
              {t(`prayers.${prayer}`)}
            </ToggleChip>
          ))}
        </div>
      </HabitSection>

      <HabitSection
        icon={BookOpenText}
        title={t("habits.quran.title")}
        streak={streak(days, "quran", today)}
      >
        <PageCounter
          label={t("habits.quran.title")}
          value={day.quran}
          onChange={(quran) => save({ quran })}
        />
      </HabitSection>

      <HabitSection
        icon={BookOpen}
        title={t("habits.book.title")}
        streak={streak(days, "book", today)}
      >
        <PageCounter
          label={t("habits.book.title")}
          value={day.book}
          onChange={(book) => save({ book })}
        />
      </HabitSection>

      <HouseSection
        rooms={rooms}
        tidied={day.rooms}
        streak={streak(days, "house", today)}
        onChange={(tidied) => save({ rooms: tidied })}
      />
    </div>
  )
}
