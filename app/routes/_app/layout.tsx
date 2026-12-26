import { useEffect } from "react"
import { Outlet, useLocation, useNavigate } from "react-router"
import { BottomNav, TAB_PATHS } from "~/components/BottomNav"
import { getSupabase, readStoredSession } from "~/lib/supabase"
import { startOutboxSync } from "~/lib/sync"

export default function AppLayout() {
  const navigate = useNavigate()
  // Settings and History are drill-downs with their own back button, so only the tabs show the bar.
  const showNav = TAB_PATHS.includes(useLocation().pathname.replace(/\/$/, ""))

  // Guards let a stored-but-expired session through without waiting for the refresh; if the
  // refresh really ends the session, bounce to sign-in. Supabase being unreachable also reports
  // INITIAL_SESSION as null but keeps the stored session, so storage is the source of truth.
  useEffect(() => {
    startOutboxSync()

    let unsubscribe: (() => void) | undefined
    let cancelled = false
    getSupabase().then((supabase) => {
      if (cancelled) return
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (
          (event === "SIGNED_OUT" || event === "INITIAL_SESSION") &&
          !session &&
          !readStoredSession()
        ) {
          navigate("/auth/sign-in", { replace: true })
        }
      })
      unsubscribe = () => subscription.unsubscribe()
    })
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [navigate])

  return (
    <>
      <main
        className={
          showNav
            ? "min-h-screen pb-[calc(4rem+env(safe-area-inset-bottom))]"
            : "min-h-screen"
        }
      >
        <Outlet />
      </main>
      {showNav && <BottomNav />}
    </>
  )
}
