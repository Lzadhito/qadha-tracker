import { useState } from "react"
import { useTranslation } from "react-i18next"
import { House, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { insertAt, toggle, type Room } from "~/lib/habits"
import { updateHabits } from "~/lib/habits-store"
import { HabitSection } from "./HabitSection"
import { ToggleChip } from "./ToggleChip"

interface HouseSectionProps {
  rooms: Room[]
  tidied: string[]
  streak: number
  onChange: (tidied: string[]) => void
}

export function HouseSection({
  rooms,
  tidied,
  streak,
  onChange,
}: HouseSectionProps) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState("")
  const label = (room: Room) => room.name ?? t(`habits.house.rooms.${room.id}`)

  const add = () => {
    const room: Room = { id: crypto.randomUUID(), name: name.trim() }
    updateHabits((h) => ({ ...h, rooms: [...h.rooms, room] }))
    setName("")
  }

  // Past days keep the room's id, so removing a room never changes a streak.
  const remove = (room: Room, index: number) => {
    updateHabits((h) => ({
      ...h,
      rooms: h.rooms.filter((r) => r.id !== room.id),
    }))
    toast(t("habits.removed", { name: label(room) }), {
      action: {
        label: t("common.undo"),
        onClick: () =>
          updateHabits((h) => ({
            ...h,
            rooms: insertAt(h.rooms, index, room),
          })),
      },
    })
  }

  return (
    <HabitSection icon={House} title={t("habits.house.title")} streak={streak}>
      {editing ? (
        <>
          <ul className="divide-y divide-border">
            {rooms.map((room, index) => (
              <li key={room.id} className="flex items-center justify-between">
                <span className="min-w-0 truncate text-sm">{label(room)}</span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-11 w-11 text-muted-foreground"
                  onClick={() => remove(room, index)}
                  aria-label={t("habits.remove", { name: label(room) })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) add()
            }}
          >
            <Input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("habits.house.roomPlaceholder")}
              aria-label={t("habits.house.roomName")}
              className="h-11"
            />
            <Button
              type="submit"
              variant="outline"
              className="h-11"
              disabled={!name.trim()}
            >
              {t("habits.house.add")}
            </Button>
          </form>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {rooms.map((room) => (
            <ToggleChip
              key={room.id}
              pressed={tidied.includes(room.id)}
              onClick={() => onChange(toggle(tidied, room.id))}
            >
              <span className="min-w-0 truncate">{label(room)}</span>
            </ToggleChip>
          ))}
        </div>
      )}
      <Button
        variant="ghost"
        className="h-11 w-full text-muted-foreground"
        onClick={() => setEditing(!editing)}
      >
        {t(editing ? "habits.house.done" : "habits.house.edit")}
      </Button>
    </HabitSection>
  )
}
