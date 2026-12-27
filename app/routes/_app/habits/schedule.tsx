import { createSignal, Show } from "solid-js"
import { useNavigate, useParams } from "@solidjs/router"
import { HabitArt } from "~/components/habits/art"
import { ChoreEditor } from "~/components/habits/chores"
import { BackButton, Screen } from "~/components/habits/parts"
import { NotFound } from "~/components/screens"
import { Button } from "~/components/ui/button"
import { updateHabit, useHabitStore, type Habit } from "~/lib/habits"
import { t } from "~/lib/i18n"

// Habits from before each day had its own text start from the habit's name.
const startingChores = (habit: Habit) =>
  habit.chores ?? Object.fromEntries((habit.weekdays ?? []).map((day) => [day, habit.name]))

function Schedule(props: { habit: Habit }) {
  const navigate = useNavigate()
  const { id, ...start } = props.habit
  const [chores, setChores] = createSignal<Record<number, string>>(startingChores({ id, ...start }))
  const back = () => navigate("/habits")

  return (
    <Screen
      action={
        <Button
          disabled={!Object.values(chores()).some((text) => text.trim())}
          onClick={() => {
            updateHabit(id, { chores: chores() })
            back()
          }}
        >
          {t("habits.saveSchedule")}
        </Button>
      }
    >
      <div class="relative">
        <HabitArt scene="tasks" class="h-[196px]" />
        <BackButton floating onBack={back} />
      </div>
      <div class="px-5 pt-4">
        <h1 class="text-[22px] font-bold break-words">{props.habit.name}</h1>
        <p class="mt-1 mb-2 text-[15px] text-muted-foreground">{t("habits.scheduleHint")}</p>
        <ChoreEditor chores={chores()} onChange={setChores} />
      </div>
    </Screen>
  )
}

export default function HabitSchedule() {
  const params = useParams<{ habitId: string }>()
  const store = useHabitStore()
  return (
    <Show when={store().habits.find((h) => h.id === params.habitId)} fallback={<NotFound />}>
      {(habit) => <Schedule habit={habit()} />}
    </Show>
  )
}
