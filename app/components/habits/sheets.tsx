import { createEffect, createSignal, Show } from "solid-js"
import { Pencil } from "@lucide/solid"
import { toast } from "solid-sonner"
import { Button, buttonVariants } from "~/components/ui/button"
import { ConfirmButton } from "~/components/ui/confirm-dialog"
import { Field } from "~/components/ui/field"
import { Sheet } from "~/components/ui/sheet"
import { createGroup, joinGroup, saveMemberName } from "~/lib/habit-sync"
import { cleanDays, earnedNote, removeHabit, streakOf, type Habit, type HabitGroup, type HabitStore } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { getLocalProfile } from "~/lib/local-profile"
import { cn } from "~/lib/utils"
import { inputClass } from "./parts"

// Opened by tapping a habit's name.
export function HabitSheet(props: {
  habit: Habit | undefined
  store: HabitStore
  today: string
  me?: string
  onClose: () => void
}) {
  return (
    <Sheet open={!!props.habit} onOpenChange={(open) => !open && props.onClose()} title={props.habit?.name ?? ""}>
      <Show when={props.habit}>
        {(habit) => (
          <>
            <p class="text-[15px]">
              {habit().kind === "quit"
                ? t("habits.clean", { count: cleanDays(habit(), props.today) })
                : t("habits.streak", { count: streakOf(props.store, habit(), props.today) })}
            </p>
            <Show when={props.store.groups?.find((g) => g.id === habit().groupId)}>
              {(group) => <p class="text-[15px]">{t("habits.sharedBy", { group: group().name })}</p>}
            </Show>
            <Show when={(habit().ownerId ?? props.me) === props.me}>
              <Show when={earnedNote(props.store, habit(), props.today)}>
                {(note) => (
                  <div class="rounded-[18px] bg-[#FFEDB3] px-4 py-3">
                    <p class="text-sm font-semibold">{t("habits.noteFromYou")}</p>
                    <p class="mt-1 break-words whitespace-pre-line">{note()}</p>
                  </div>
                )}
              </Show>
              <a href={`/habits/${habit().id}/edit`} class={cn(buttonVariants({ variant: "secondary" }), "w-full")}>
                <Pencil />
                {t("habits.edit")}
              </a>
              <ConfirmButton
                label={t("habits.remove")}
                title={t("habits.removeTitle", { name: habit().name })}
                description={t("habits.removeBody")}
                confirmLabel={t("habits.remove")}
                onConfirm={async () => {
                  removeHabit(habit().id)
                  props.onClose()
                }}
              />
            </Show>
          </>
        )}
      </Show>
    </Sheet>
  )
}

// Runs a group request; a failure says so and keeps what was typed.
function useRequest() {
  const [busy, setBusy] = createSignal(false)
  const run = async (request: () => Promise<void>) => {
    setBusy(true)
    try {
      await request()
    } catch {
      toast.error(t("habits.groupFailed"))
    } finally {
      setBusy(false)
    }
  }
  return [busy, run] as const
}

// Make a group, or join one with its code.
export function TogetherSheet(props: { open: boolean; onOpenChange: (open: boolean) => void; onDone: (groupId: string) => void }) {
  const [myName, setMyName] = createSignal(getLocalProfile().name ?? "")
  const [groupName, setGroupName] = createSignal("")
  const [code, setCode] = createSignal("")
  const [busy, run] = useRequest()

  const submit = (request: () => Promise<string>) => (event: Event) => {
    event.preventDefault()
    void run(async () => {
      const id = await request()
      setGroupName("")
      setCode("")
      props.onOpenChange(false)
      props.onDone(id)
    })
  }

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange} title={t("habits.together")}>
      <p class="text-[15px]">{t("habits.togetherHint")}</p>
      <Field label={t("habits.myName")}>
        {(id) => <input id={id} class={inputClass} maxlength="40" autocomplete="given-name" value={myName()} onInput={(e) => setMyName(e.currentTarget.value)} />}
      </Field>
      <form class="space-y-3" onSubmit={submit(() => createGroup(groupName(), myName()))}>
        <Field label={t("habits.groupName")}>
          {(id) => (
            <input
              id={id}
              class={inputClass}
              maxlength="60"
              placeholder={t("habits.groupPlaceholder")}
              value={groupName()}
              onInput={(e) => setGroupName(e.currentTarget.value)}
            />
          )}
        </Field>
        <Button type="submit" disabled={busy() || !groupName().trim() || !myName().trim()}>
          {t("habits.createGroup")}
        </Button>
      </form>
      <form class="space-y-3 border-t pt-4" onSubmit={submit(() => joinGroup(code(), myName()))}>
        <p class="font-bold">{t("habits.haveCode")}</p>
        <Field label={t("habits.inviteCode")}>
          {(id) => (
            <input
              id={id}
              class={`${inputClass} uppercase`}
              autocapitalize="characters"
              autocomplete="off"
              value={code()}
              onInput={(e) => setCode(e.currentTarget.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="secondary" disabled={busy() || !code().trim() || !myName().trim()}>
          {t("habits.joinGroup")}
        </Button>
      </form>
    </Sheet>
  )
}

export function InviteSheet(props: { group: HabitGroup | undefined; onClose: () => void }) {
  // Keeps the text in place while the sheet slides away.
  const [shown, setShown] = createSignal<HabitGroup | undefined>()
  createEffect(
    () => props.group,
    (group) => {
      if (group) setShown(group)
    }
  )

  const share = async (group: HabitGroup) => {
    const text = t("habits.shareText", { group: group.name, code: group.inviteCode })
    if (navigator.share) {
      // Rejects when the user closes the share menu
      await navigator.share({ text }).catch(() => {})
      return
    }
    await navigator.clipboard.writeText(group.inviteCode)
    toast(t("habits.copied"))
  }

  return (
    <Sheet open={!!props.group} onOpenChange={(open) => !open && props.onClose()} title={t("habits.inviteTo", { group: shown()?.name ?? "" })}>
      <Show when={shown()}>
        {(group) => (
          <>
            <p class="text-[15px]">{t("habits.inviteHint")}</p>
            <p class="rounded-xl bg-muted py-4 text-center text-3xl font-bold tracking-[0.2em]">{group().inviteCode}</p>
            <Button onClick={() => void share(group())}>{t("habits.shareCode")}</Button>
          </>
        )}
      </Show>
    </Sheet>
  )
}

// For members from before groups asked for a name.
export function NameForm() {
  const [name, setName] = createSignal(getLocalProfile().name ?? "")
  const [busy, run] = useRequest()
  return (
    <form
      class="space-y-3 rounded-[18px] bg-muted p-4"
      onSubmit={(event) => {
        event.preventDefault()
        void run(() => saveMemberName(name()))
      }}
    >
      <Field label={t("habits.myName")}>
        {(id) => <input id={id} class={`${inputClass} bg-white`} maxlength="40" value={name()} onInput={(e) => setName(e.currentTarget.value)} />}
      </Field>
      <Button type="submit" disabled={busy() || !name().trim()}>
        {t("habits.saveName")}
      </Button>
    </form>
  )
}
