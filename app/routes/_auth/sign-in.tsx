import { createSignal, For, Show } from "solid-js"
import { SKY } from "~/components/prayer/sky"
import { Button } from "~/components/ui/button"
import { Field, Input } from "~/components/ui/field"
import { signInWithGoogle, signInWithMagicLink } from "~/lib/auth"
import { t } from "~/lib/i18n"
import { PRAYERS } from "~/lib/queries/use-remaining"

export default function SignIn() {
  const [email, setEmail] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [sent, setSent] = createSignal(false)
  const [failed, setFailed] = createSignal(false)

  const run = async (signIn: () => Promise<{ error: unknown }>) => {
    setLoading(true)
    setFailed(false)
    try {
      const { error } = await signIn()
      if (error) throw error
      return true
    } catch (error) {
      console.error(error)
      setFailed(true)
      return false
    } finally {
      setLoading(false)
    }
  }

  const sendLink = async () => {
    if (await run(() => signInWithMagicLink(email()))) setSent(true)
  }

  return (
    <main>
      <header class="bg-secondary">
        <div class="mx-auto max-w-lg px-5 pt-14 pb-8">
          <img src="/sujud.svg" class="size-12" alt="" />
          <h1 class="mt-3 text-[38px] leading-none font-bold tracking-tight">{t("auth.title")}</h1>
          <p class="mt-2">{t("auth.subtitle")}</p>
        </div>
      </header>
      <div aria-hidden="true">
        <For each={PRAYERS}>{(prayer) => <div class="h-3" style={{ background: SKY[prayer].band }} />}</For>
      </div>
      <div class="mx-auto max-w-lg space-y-5 px-5 py-6">
        <Show when={!sent()} fallback={<p role="status">{t("auth.checkEmail")}</p>}>
          <form
            class="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              sendLink()
            }}
          >
            <Field label={t("auth.email")}>
              {(id) => (
                <Input
                  id={id}
                  type="email"
                  autocomplete="email"
                  placeholder={t("auth.emailPlaceholder")}
                  value={email()}
                  onInput={(e) => setEmail(e.currentTarget.value)}
                  disabled={loading()}
                />
              )}
            </Field>
            <Button type="submit" disabled={loading() || !email()} class="w-full">
              {loading() ? t("common.loading") : t("auth.sendMagicLink")}
            </Button>
          </form>
          <p class="text-center text-sm text-muted-foreground">{t("common.or")}</p>
          <Button variant="outline" onClick={() => run(signInWithGoogle)} disabled={loading()} class="w-full">
            {t("auth.continueGoogle")}
          </Button>
          <Show when={failed()}>
            <p role="alert" class="text-sm text-destructive">
              {t("auth.failed")}
            </p>
          </Show>
        </Show>
        <p class="text-center text-sm text-muted-foreground">{t("auth.privacy")}</p>
      </div>
    </main>
  )
}
