import { Show } from "solid-js"
import { useParams } from "@solidjs/router"
import { HabitForm } from "~/components/habits/HabitForm"
import { NotFound } from "~/components/screens"
import { useHabitStore } from "~/lib/habits"
import { readStoredSession } from "~/lib/supabase"

export default function EditHabit() {
  const params = useParams<{ habitId: string }>()
  const store = useHabitStore()
  const me = readStoredSession()?.user.id
  // Only the member who made a shared habit can change it.
  const mine = () => store().habits.find((h) => h.id === params.habitId && (h.ownerId ?? me) === me)
  return (
    <Show when={mine()} fallback={<NotFound />}>
      {(habit) => <HabitForm habit={habit()} />}
    </Show>
  )
}
