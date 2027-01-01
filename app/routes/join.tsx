import { createSignal, For, Match, onSettled, Show, Switch, untrack } from "solid-js"
import { useNavigate, useParams } from "@solidjs/router"
import { HabitArt } from "~/components/habits/art"
import { Avatar, inputClass, tintAt } from "~/components/habits/parts"
import { Button, buttonVariants } from "~/components/ui/button"
import { Field } from "~/components/ui/field"
import { track } from "~/lib/analytics"
import { signInWithGoogle } from "~/lib/auth"
import { markStarted } from "~/lib/guards"
import { joinGroup } from "~/lib/habit-sync"
import type { HabitKind } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { clearPendingInvite, pendingInvite, savePendingInvite } from "~/lib/invite"
import { getLocalProfile } from "~/lib/local-profile"
import { getSupabase, readStoredSession } from "~/lib/supabase"

interface Preview {
  name: string
  inviter: string | null
  count: number
  habits: { name: string; kind: HabitKind; target: number | null; unit: string | null }[]
}

// How friends see a new member until they change it: their first name at Google. Never the email.
function firstName(): string {
  const meta = readStoredSession()?.user.user_metadata as { full_name?: string; name?: string } | undefined
  return (getLocalProfile().name || meta?.full_name || meta?.name || "").trim().split(/\s+/)[0].slice(0, 40)
}

// Opened from an invite link, signed in or not.
export default function Join() {
  const params = useParams<{ code: string }>()
  const navigate = useNavigate()
  const code = untrack(() => params.code).toUpperCase()
  const signedIn = !!readStoredSession()
  // null: the link leads nowhere; "unknown": the server can't say what is behind it
  const [preview, setPreview] = createSignal<Preview | "unknown" | null | undefined>()
  const [name, setName] = createSignal(firstName())
  const [busy, setBusy] = createSignal(false)
  const [problem, setProblem] = createSignal<string | undefined>()

  const load = async () => {
    try {
      const supabase = await getSupabase()
      const { data, error } = await supabase.rpc("habit_invite_preview", { code })
      // Without the preview (migration 16), joining still works.
      setPreview(error ? "unknown" : (data as Preview | null))
    } catch {
      setPreview("unknown")
    }
  }

  const join = async (myName: string) => {
    setBusy(true)
    setProblem(undefined)
    try {
      const groupId = await joinGroup(code, myName)
      clearPendingInvite()
      markStarted()
      track("group_joined")
      navigate(`/habits/group/${groupId}`, { replace: true })
    } catch (error) {
      clearPendingInvite()
      const message = (error as { message?: string }).message ?? ""
      setProblem(message.includes("full") ? t("invite.full") : message.includes("not found") ? t("invite.gone") : t("habits.groupFailed"))
      setBusy(false)
    }
  }

  const signIn = async () => {
    setBusy(true)
    savePendingInvite(code)
    const { error } = await signInWithGoogle()
    if (error) {
      setProblem(t("auth.failed"))
      setBusy(false)
    }
  }

  onSettled(() => {
    // Back from Google: they already asked to join.
    if (signedIn && pendingInvite() === code) void join(firstName())
    void load()
  })

  const shown = () => {
    const p = preview()
    return p && p !== "unknown" ? p : undefined
  }

  return (
    <main class="mx-auto flex min-h-svh max-w-lg flex-col">
      <HabitArt scene="group" class="h-[230px] shrink-0" />
      <div class="flex flex-1 flex-col items-center gap-4 px-6 pb-10 text-center">
        <Switch>
          <Match when={preview() === null}>
            <h1 class="pt-6 text-2xl font-bold">{t("invite.gone")}</h1>
            <a href="/" class={buttonVariants({ variant: "secondary" })}>
              {t("common.home")}
            </a>
          </Match>
          <Match when={preview() !== undefined}>
            <Show when={shown()} fallback={<h1 class="pt-6 text-2xl font-bold">{t("invite.plain")}</h1>}>
              {(group) => (
                <>
                  <span class="-mt-10 rounded-full ring-4 ring-white">
                    <Avatar person={{ label: group().inviter ?? group().name, color: "#F8D8E1" }} size={80} />
                  </span>
                  <h1 class="text-2xl leading-tight font-bold break-words text-balance">
                    {group().inviter
                      ? t("invite.title", { name: group().inviter, group: group().name })
                      : t("invite.titleNoName", { group: group().name })}
                  </h1>
                  <p class="text-sm">{t("invite.people", { count: group().count })}</p>
                  <ul class="w-full space-y-2 text-left">
                    <For each={group().habits}>
                      {(habit, index) => (
                        <li class="rounded-[18px] px-4 py-3" style={{ background: tintAt(index()).fill }}>
                          <p class="font-bold break-words">{habit.name}</p>
                          <Show when={habit.kind === "count"}>
                            <p class="text-sm">
                              {habit.target} {habit.unit}
                            </p>
                          </Show>
                        </li>
                      )}
                    </For>
                  </ul>
                </>
              )}
            </Show>
            <Show when={signedIn}>
              <div class="w-full text-left">
                <Field label={t("habits.myName")}>
                  {(id) => <input id={id} class={inputClass} maxlength="40" autocomplete="given-name" value={name()} onInput={(e) => setName(e.currentTarget.value)} />}
                </Field>
              </div>
            </Show>
            <Show when={problem()}>
              <p role="alert" class="text-sm text-destructive">
                {problem()}
              </p>
            </Show>
            <Button disabled={busy() || (signedIn && !name().trim())} onClick={() => void (signedIn ? join(name()) : signIn())}>
              {signedIn ? t("habits.joinGroup") : t("invite.google")}
            </Button>
            <Show when={!signedIn}>
              <p class="text-sm text-balance text-muted-foreground">{t("invite.nameHint")}</p>
            </Show>
          </Match>
        </Switch>
      </div>
    </main>
  )
}
