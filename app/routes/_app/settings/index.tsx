import { createSignal, For, lazy, Loading, onSettled, Show } from "solid-js"
import { useNavigate } from "@solidjs/router"
import { ChevronRight } from "@lucide/solid"
import { toast } from "solid-sonner"
import { AppCards } from "~/components/habits/AppCards"
import { Page } from "~/components/screens"
import { Button } from "~/components/ui/button"
import { Field, Input, Select } from "~/components/ui/field"
import { Skeleton } from "~/components/ui/surface"
import { signOut } from "~/lib/auth"
import { hasQadha } from "~/lib/guards"
import i18n, { locale, t } from "~/lib/i18n"
import { lastScreen } from "~/lib/last-screen"
import { getLocalProfile, saveLocalProfile } from "~/lib/local-profile"
import { useFastingRemaining, usePrayerRemaining } from "~/lib/queries/use-remaining"
import { getSupabase, readStoredSession } from "~/lib/supabase"

const AdjustSheet = lazy(() => import("~/components/prayer/AdjustSheet").then((m) => ({ default: m.AdjustSheet })))

const LINKS = [
  { href: "/settings/data", label: "settings.dataPrivacy" },
  { href: "/settings/about", label: "settings.about" },
] as const

const LOCALES = [
  { value: "id", label: "Bahasa Indonesia" },
  { value: "en", label: "English" },
] as const

const TIMEZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "Asia/Kuala_Lumpur"].map(
  (zone) => ({ value: zone, label: zone })
)

const row = "flex min-h-12 w-full cursor-pointer items-center justify-between py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"

interface Profile {
  name: string
  language: "id" | "en"
  timezone: string
}

async function loadProfile(): Promise<Profile> {
  const profile: Profile = { name: getLocalProfile().name ?? "", language: locale(), timezone: "Asia/Jakarta" }
  const uid = readStoredSession()?.user.id
  if (!uid) return profile
  const supabase = await getSupabase()
  const { data } = await supabase.from("profiles").select("locale, timezone").eq("user_id", uid).maybeSingle()
  if (data?.locale === "id" || data?.locale === "en") profile.language = data.locale
  if (data?.timezone) profile.timezone = data.timezone
  return profile
}

function ProfileForm(props: { initial: Profile }) {
  const [name, setName] = createSignal(() => props.initial.name)
  const [language, setLanguage] = createSignal(() => props.initial.language)
  const [timezone, setTimezone] = createSignal(() => props.initial.timezone)
  const [saving, setSaving] = createSignal(false)

  const save = async () => {
    const chosen = language()
    setSaving(true)
    try {
      saveLocalProfile({ name: name() })
      const uid = readStoredSession()?.user.id
      if (!uid) throw new Error("Not signed in")
      const supabase = await getSupabase()
      const { error } = await supabase
        .from("profiles")
        .update({ locale: chosen, timezone: timezone() })
        .eq("user_id", uid)
      if (error) throw error
      await i18n.changeLanguage(chosen)
      toast.success(t("settings.saved"))
    } catch {
      toast.error(t("settings.saveFailed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      class="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <Field label={t("settings.displayName")}>
        {(id) => (
          <Input
            id={id}
            value={name()}
            onInput={(e) => setName(e.currentTarget.value)}
            placeholder={t("settings.displayNamePlaceholder")}
          />
        )}
      </Field>
      <Field label={t("settings.language")}>
        {(id) => <Select id={id} value={language()} options={LOCALES} onChange={(v) => setLanguage(v)} />}
      </Field>
      <Field label={t("settings.timezone")}>
        {(id) => <Select id={id} value={timezone()} options={TIMEZONES} onChange={(v) => setTimezone(v)} />}
      </Field>
      <Button type="submit" disabled={saving()} class="w-full">
        {saving() ? t("common.saving") : t("settings.saveProfile")}
      </Button>
    </form>
  )
}

export default function Settings() {
  const navigate = useNavigate()
  const [profile, setProfile] = createSignal<Profile>()
  const prayers = usePrayerRemaining()
  const fasting = useFastingRemaining()
  const [adjustOpen, setAdjustOpen] = createSignal(false)
  const [qadha, setQadha] = createSignal(false)

  onSettled(() => {
    // Offline and unknown: leave the row hidden.
    Promise.resolve(hasQadha()).then(setQadha, () => {})
    loadProfile().then((loaded) => {
      setProfile(() => loaded)
      if (loaded.language !== i18n.resolvedLanguage) i18n.changeLanguage(loaded.language)
    })
  })

  const leave = async () => {
    await signOut()
    navigate("/auth/sign-in")
  }

  return (
    <Page title={t("settings.title")} back={lastScreen()}>
      <section class="space-y-4">
        <h2 class="text-lg font-bold">{t("settings.profile")}</h2>
        <Show when={profile()} fallback={<Skeleton class="h-64" />}>
          {(loaded) => <ProfileForm initial={loaded()} />}
        </Show>
      </section>

      <nav class="divide-y divide-border border-y border-border">
        <Show when={qadha()}>
          {/* The way to the qadha page for whoever removed its habit */}
          <a href="/log" class={row}>
            {t("nav.qadha")}
            <ChevronRight class="size-5 text-muted-foreground" />
          </a>
          <button
            type="button"
            disabled={!prayers() || !fasting()}
            onClick={() => setAdjustOpen(true)}
            class={row}
          >
            {t("log.adjustRemaining")}
            <ChevronRight class="size-5 text-muted-foreground" />
          </button>
        </Show>
        <For each={LINKS}>
          {(link) => (
            <a href={link.href} class={row}>
              {t(link.label)}
              <ChevronRight class="size-5 text-muted-foreground" />
            </a>
          )}
        </For>
      </nav>

      <AppCards title={t("habits.apps.more")} />

      <Button variant="outline-destructive" class="w-full" onClick={leave}>
        {t("settings.signOut")}
      </Button>

      <Loading>
        <AdjustSheet
          open={adjustOpen()}
          onOpenChange={setAdjustOpen}
          prayers={prayers() ?? []}
          fasting={fasting()?.displayRemaining ?? 0}
        />
      </Loading>
    </Page>
  )
}
