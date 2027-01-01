import { onSettled } from "solid-js"
import { track } from "~/lib/analytics"
import { useNavigate } from "@solidjs/router"
import { AuthScreen } from "~/components/auth/AuthScreen"
import { locale, t } from "~/lib/i18n"
import { pendingInvite } from "~/lib/invite"
import { getSupabase } from "~/lib/supabase"

async function resolvePostAuth(userId: string) {
  const supabase = await getSupabase()
  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id")
    .eq("user_id", userId)
    .single()

  if (!profile) {
    await supabase
      .from("profiles")
      .insert({ user_id: userId, locale: locale(), timezone: "Asia/Jakarta" })
  }
  // Back to the invite they signed in for. Otherwise home, which sends a new user to the welcome screen.
  const code = pendingInvite()
  return code ? `/join/${code}` : "/"
}

export default function Callback() {
  const navigate = useNavigate()

  onSettled(() => {
    let cancelled = false
    let cleanup = () => {}

    const finish = async (userId: string | undefined) => {
      if (userId) track("login")
      navigate(userId ? await resolvePostAuth(userId) : "/auth/sign-in")
    }

    getSupabase().then((supabase) => {
      if (cancelled) return
      const code = new URL(window.location.href).searchParams.get("code")

      if (code) {
        // PKCE flow
        supabase.auth
          .exchangeCodeForSession(code)
          .then(({ data, error }) => finish(error ? undefined : data.user?.id))
        return
      }

      // Implicit flow (the default, used by Google sign-in): supabase-js sets the session from the URL hash and fires SIGNED_IN.
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (event !== "SIGNED_IN" || !session?.user) return
        cleanup()
        finish(session.user.id)
      })

      // No event fires for a stale or invalid link.
      const timeout = setTimeout(() => {
        cleanup()
        finish(undefined)
      }, 5000)

      cleanup = () => {
        data.subscription.unsubscribe()
        clearTimeout(timeout)
      }
    })

    return () => {
      cancelled = true
      cleanup()
    }
  })

  return (
    <AuthScreen>
      <p role="status" class="pt-4 text-center text-lg font-semibold">
        {t("auth.signingIn")}
      </p>
    </AuthScreen>
  )
}
