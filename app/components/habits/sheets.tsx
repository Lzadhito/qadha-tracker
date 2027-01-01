import { createEffect, createSignal, createUniqueId, For, Show, untrack } from "solid-js"
import { NotebookPen, Pencil } from "@lucide/solid"
import { toast } from "solid-sonner"
import { Button, buttonVariants } from "~/components/ui/button"
import { ConfirmButton } from "~/components/ui/confirm-dialog"
import { Field } from "~/components/ui/field"
import { Sheet } from "~/components/ui/sheet"
import { track } from "~/lib/analytics"
import { formatFullDate } from "~/lib/format"
import { createGroup, joinGroup, leaveGroup, newInviteCode, removeMember, saveGroupName, saveMemberName } from "~/lib/habit-sync"
import {
  cleanDays,
  earnedNote,
  linkOf,
  MAX_REFLECTION,
  reflectionOn,
  reflectionsOf,
  removeHabit,
  setReflection,
  streakOf,
  updateHabit,
  type Habit,
  type HabitGroup,
  type HabitStore,
} from "~/lib/habits"
import { t } from "~/lib/i18n"
import { inviteLink } from "~/lib/invite"
import { getLocalProfile } from "~/lib/local-profile"
import { cn } from "~/lib/utils"
import { Avatar, inputClass, type Person } from "./parts"

// Opened by tapping a habit's name.
export function HabitSheet(props: {
  habit: Habit | undefined
  store: HabitStore
  today: string
  me?: string
  onReflect: (habit: Habit) => void
  onInvite: (group: HabitGroup) => void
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
              {(group) => (
                <div class="flex items-center justify-between gap-3">
                  <p class="min-w-0 text-[15px] break-words">{t("habits.sharedBy", { group: group().name })}</p>
                  <Button variant="secondary" onClick={() => props.onInvite(group())}>
                    {t("habits.invite")}
                  </Button>
                </div>
              )}
            </Show>
            <Show when={reflectionsOf(props.store, habit().id).length > 0}>
              <section>
                <h3 class="text-[15px] font-bold">{t("habits.reflections")}</h3>
                <ul class="mt-2 max-h-[38svh] space-y-2 overflow-y-auto">
                  <For each={reflectionsOf(props.store, habit().id)} keyed={(entry) => entry.day}>
                    {(entry) => (
                      <li class="rounded-xl bg-muted px-3 py-2.5">
                        <p class="text-sm text-muted-foreground">{formatFullDate(new Date(`${entry().day}T00:00`))}</p>
                        <p class="break-words whitespace-pre-wrap">{entry().text}</p>
                      </li>
                    )}
                  </For>
                </ul>
              </section>
            </Show>
            <Show when={habit().reflect}>
              <Button variant="secondary" class="w-full" onClick={() => props.onReflect(habit())}>
                <NotebookPen />
                {reflectionOn(props.store, props.today, habit().id) ? t("habits.reflectEdit") : t("habits.reflectWrite")}
              </Button>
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
              <Show when={habit().groupId}>
                <div class="space-y-1.5">
                  <Button
                    variant="outline"
                    class="w-full"
                    onClick={() => {
                      updateHabit(habit().id, { groupId: undefined, each: false })
                      props.onClose()
                    }}
                  >
                    {t("habits.stopSharing")}
                  </Button>
                  <p class="text-sm text-muted-foreground">{t("habits.stopSharingHint")}</p>
                </div>
              </Show>
              <ConfirmButton
                label={t("habits.remove")}
                title={t("habits.removeTitle", { name: habit().name })}
                description={t(linkOf(habit()) === "qadha" ? "qadhaHabit.removeBody" : habit().groupId ? "habits.removeSharedBody" : "habits.removeBody")}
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

// Asked after the day's check-off, and opened from the habit's details. Closing it writes nothing.
export function ReflectSheet(props: { habit: Habit | undefined; store: HabitStore; today: string; onClose: () => void }) {
  return (
    <Sheet open={!!props.habit} onOpenChange={(open) => !open && props.onClose()} title={props.habit?.name ?? ""}>
      <Show when={props.habit}>
        {(habit) => <ReflectForm habit={habit()} store={props.store} today={props.today} onClose={props.onClose} />}
      </Show>
    </Sheet>
  )
}

function ReflectForm(props: { habit: Habit; store: HabitStore; today: string; onClose: () => void }) {
  // Fixed when it opens: midnight may pass while writing.
  const { id, day, before } = untrack(() => ({
    id: props.habit.id,
    day: props.today,
    before: reflectionOn(props.store, props.today, props.habit.id),
  }))
  const fieldId = createUniqueId()
  const [text, setText] = createSignal(before)
  return (
    <form
      class="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        setReflection(day, id, text())
        props.onClose()
      }}
    >
      <div>
        <label for={fieldId} class="mb-2 block text-[22px] leading-tight font-bold">
          {t("habits.reflectQuestion")}
        </label>
        <textarea
          id={fieldId}
          class={cn(inputClass, "h-auto resize-none py-2.5 font-normal")}
          rows="4"
          maxlength={MAX_REFLECTION}
          placeholder={t("habits.reflectPlaceholder")}
          value={text()}
          onInput={(e) => setText(e.currentTarget.value)}
        />
        <p class="mt-1.5 text-sm text-muted-foreground">{t("habits.reflectPrivate")}</p>
      </div>
      <div class="flex justify-end gap-2.5">
        <Button type="button" variant="outline" onClick={() => props.onClose()}>
          {before ? t("common.cancel") : t("habits.reflectSkip")}
        </Button>
        <Button type="submit" disabled={text().trim() === before}>
          {t("habits.reflectSave")}
        </Button>
      </div>
    </form>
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
    const url = inviteLink(group.inviteCode)
    const text = t("habits.shareText", { group: group.name, url })
    track("invite_sent")
    if (navigator.share) {
      // Rejects when the user closes the share menu
      await navigator.share({ text }).catch(() => {})
      return
    }
    await navigator.clipboard.writeText(url)
    toast(t("habits.copied"))
  }

  return (
    <Sheet open={!!props.group} onOpenChange={(open) => !open && props.onClose()} title={t("habits.inviteTo", { group: shown()?.name ?? "" })}>
      <Show when={shown()}>
        {(group) => (
          <>
            <p class="text-[15px]">{t("habits.inviteHint")}</p>
            <p class="text-sm text-muted-foreground">{t("habits.inviteSees")}</p>
            <Button onClick={() => void share(group())}>{t("habits.shareLink")}</Button>
            <p class="text-sm">{t("habits.inviteByCode")}</p>
            <p class="rounded-xl bg-muted py-4 text-center text-3xl font-bold tracking-[0.2em]">{group().inviteCode}</p>
          </>
        )}
      </Show>
    </Sheet>
  )
}

// Who is in the group: leave it, and for its creator, remove someone or change the code.
export function MembersSheet(props: {
  group: HabitGroup
  people: Person[]
  me?: string
  open: boolean
  onClose: () => void
  onLeft: () => void
}) {
  const [busy, run] = useRequest()
  return (
    <Sheet open={props.open} onOpenChange={(open) => !open && props.onClose()} title={t("habits.members")}>
      <ul class="space-y-2">
        <For each={props.people} keyed={(person) => person.id}>
          {(person) => (
            <li class="flex min-h-11 items-center gap-2.5">
              <Avatar person={person()} />
              <span class="min-w-0 flex-1 truncate font-semibold">{person().label}</span>
              <Show when={props.group.createdByMe && person().id !== props.me}>
                <div class="w-28">
                  <ConfirmButton
                    label={t("common.remove")}
                    title={t("habits.removeMemberTitle", { name: person().label })}
                    description={t("habits.removeMemberBody")}
                    confirmLabel={t("common.remove")}
                    disabled={busy()}
                    onConfirm={() => run(() => removeMember(props.group.id, person().id))}
                  />
                </div>
              </Show>
            </li>
          )}
        </For>
      </ul>
      <Show when={props.group.members?.find((m) => m.id === props.me)?.name} keyed>
        {(current) => {
          const [name, setName] = createSignal(current)
          return (
            <form
              class="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void run(() => saveGroupName(props.group.id, name()))
              }}
            >
              <div class="min-w-0 flex-1">
                <Field label={t("habits.myName")}>
                  {(id) => <input id={id} class={inputClass} maxlength="40" value={name()} onInput={(e) => setName(e.currentTarget.value)} />}
                </Field>
              </div>
              <Button type="submit" variant="secondary" class="mb-1.5" disabled={busy() || !name().trim() || name().trim() === current}>
                {t("habits.saveName")}
              </Button>
            </form>
          )
        }}
      </Show>
      <Show when={props.group.createdByMe}>
        <div class="space-y-1.5">
          <Button
            variant="outline"
            class="w-full"
            disabled={busy()}
            onClick={() =>
              void run(async () => {
                await newInviteCode(props.group.id)
                toast(t("habits.codeChanged"))
              })
            }
          >
            {t("habits.newCode")}
          </Button>
          <p class="text-sm text-muted-foreground">{t("habits.newCodeHint")}</p>
        </div>
      </Show>
      <ConfirmButton
        label={t("habits.leave")}
        title={t("habits.leaveTitle", { group: props.group.name })}
        description={t("habits.leaveBody")}
        confirmLabel={t("habits.leave")}
        disabled={busy()}
        onConfirm={() =>
          run(async () => {
            // Away first: this page has nothing to show once the group is gone.
            await leaveGroup(props.group.id)
            props.onLeft()
          })
        }
      />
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
