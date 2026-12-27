import { createSignal, Show } from "solid-js"
import { AuthScreen } from "~/components/auth/AuthScreen"
import { Button } from "~/components/ui/button"
import { Field, Input } from "~/components/ui/field"
import { signInWithGoogle, signInWithMagicLink } from "~/lib/auth"
import { t } from "~/lib/i18n"

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48">
      <path
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        fill="#EA4335"
      />
      <path
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        fill="#4285F4"
      />
      <path
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        fill="#FBBC05"
      />
      <path
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        fill="#34A853"
      />
    </svg>
  )
}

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
    <AuthScreen>
      <Show
        when={!sent()}
        fallback={
          <div class="space-y-5 text-center">
            <div role="status">
              <h2 class="text-2xl font-bold tracking-tight">
                {t("auth.checkEmail")}
              </h2>
              <p class="mt-1.5">{t("auth.linkSentTo")}</p>
              <p class="font-semibold break-words">{email()}</p>
            </div>
            <Button variant="outline" onClick={() => setSent(false)}>
              {t("auth.otherEmail")}
            </Button>
          </div>
        }
      >
        <div class="space-y-5">
          <Button
            variant="outline"
            onClick={() => run(signInWithGoogle)}
            disabled={loading()}
            class="w-full"
          >
            <GoogleLogo />
            {t("auth.continueGoogle")}
          </Button>
          <div class="flex items-center gap-3 text-sm text-muted-foreground">
            <span class="h-px flex-1 bg-border" />
            {t("common.or")}
            <span class="h-px flex-1 bg-border" />
          </div>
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
                  required
                  placeholder={t("auth.emailPlaceholder")}
                  value={email()}
                  onInput={(e) => setEmail(e.currentTarget.value)}
                  disabled={loading()}
                />
              )}
            </Field>
            <Button type="submit" disabled={loading()} class="w-full">
              {loading() ? t("common.loading") : t("auth.sendMagicLink")}
            </Button>
          </form>
          <Show when={failed()}>
            <p role="alert" class="text-sm text-destructive">
              {t("auth.failed")}
            </p>
          </Show>
          <p class="text-center text-sm text-balance text-muted-foreground">
            {t("auth.privacy")}
          </p>
        </div>
      </Show>
    </AuthScreen>
  )
}
