import { createEffect, createMemo, lazy, onSettled, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { createRouter, useLocation, useNavigate, type RouteSectionProps } from "@solidjs/router"
import { LoadingScreen, NotFound } from "~/components/screens"
import { requireNew, requireStarted, requireUnonboarded } from "~/lib/guards"
import { readStoredSession, getSupabase } from "~/lib/supabase"
import { startOutboxSync } from "~/lib/sync"
import { rememberScreen } from "~/lib/last-screen"
import { QadhaGate } from "~/components/qadha/QadhaGate"
// Home is what people open, so it ships in the first file; other screens load when visited.
import Habits from "~/routes/_app/habits/index"

function Redirect(props: { to: string }) {
  const navigate = useNavigate()
  onSettled(() => navigate(props.to, { replace: true }))
  return null
}

// Shows its children only once `check` says the user belongs here.
function Guarded(props: { check: typeof requireStarted; children: JSX.Element }) {
  const navigate = useNavigate()
  const destination = createMemo(() => props.check())
  createEffect(destination, (to) => {
    if (to) navigate(to, { replace: true })
  })
  return (
    <Show when={destination() === null} fallback={<LoadingScreen />}>
      {props.children}
    </Show>
  )
}

function AppLayout(props: RouteSectionProps) {
  const navigate = useNavigate()
  const location = useLocation()
  // Forms with their own button at the bottom
  const fullScreen = () => /^\/habits\/(new|[^/]+\/(edit|schedule))$/.test(location.pathname)

  createEffect(() => location.pathname, rememberScreen)

  // The guard lets a stored-but-expired session through without waiting for the refresh; if the
  // refresh really ends the session, bounce to sign-in. Supabase being unreachable also reports
  // INITIAL_SESSION as null but keeps the stored session, so storage is the source of truth.
  onSettled(() => {
    startOutboxSync()

    let unsubscribe: (() => void) | undefined
    let cancelled = false
    getSupabase().then(
      (supabase) => {
        if (cancelled) return
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          if ((event === "SIGNED_OUT" || event === "INITIAL_SESSION") && !session && !readStoredSession()) {
            navigate("/auth/sign-in", { replace: true })
          }
        })
        unsubscribe = () => data.subscription.unsubscribe()
      },
      () => {} // offline before supabase-js was cached: the next call retries
    )
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  })

  return (
    <Guarded check={requireStarted}>
      <main class={fullScreen() ? undefined : "pb-[calc(1.5rem+env(safe-area-inset-bottom))]"}>{props.children}</main>
    </Guarded>
  )
}

const Landing = lazy(() => import("~/routes/landing"))

// The site's address: signed-in people go straight to their habits, everyone else sees what the app
// is. The installed app also starts here, and whoever has it needs no advertisement.
function Front() {
  if (readStoredSession()) return <Redirect to="/habits" />
  if (matchMedia("(display-mode: standalone)").matches) return <Redirect to="/auth/sign-in" />
  return <Landing />
}

const OnboardingLayout = lazy(() => import("~/routes/_onboarding/layout"))
const Welcome = lazy(() => import("~/routes/welcome"))
const Log = lazy(() => import("~/routes/_app/log"))
const History = lazy(() => import("~/routes/_app/history/index"))
const HistoryEntry = lazy(() => import("~/routes/_app/history/entry"))

export const Router = createRouter({
  routes: [
    { path: "/", component: Front },
    { path: "/auth/sign-in", component: lazy(() => import("~/routes/_auth/sign-in")) },
    { path: "/join/:code", component: lazy(() => import("~/routes/join")) },
    { path: "/auth/sign-up", component: () => <Redirect to="/auth/sign-in" /> },
    { path: "/auth/callback", component: lazy(() => import("~/routes/_auth/callback")) },
    {
      path: "/welcome",
      component: () => (
        <Guarded check={requireNew}>
          <Welcome />
        </Guarded>
      ),
    },
    {
      path: "/onboarding",
      component: (props: RouteSectionProps) => (
        <Guarded check={requireUnonboarded}>
          <OnboardingLayout>{props.children}</OnboardingLayout>
        </Guarded>
      ),
      children: [
        { path: "/why", component: lazy(() => import("~/routes/_onboarding/why")) },
        { path: "/basics", component: lazy(() => import("~/routes/_onboarding/basics")) },
        { path: "/baligh", component: lazy(() => import("~/routes/_onboarding/baligh")) },
        { path: "/prayers", component: lazy(() => import("~/routes/_onboarding/prayers")) },
        { path: "/fasting", component: lazy(() => import("~/routes/_onboarding/fasting")) },
        { path: "/menstruation", component: lazy(() => import("~/routes/_onboarding/menstruation")) },
        { path: "/review", component: lazy(() => import("~/routes/_onboarding/review")) },
      ],
    },
    {
      path: "/",
      component: AppLayout,
      children: [
        {
          path: "/log",
          component: () => (
            <QadhaGate>
              <Log />
            </QadhaGate>
          ),
        },
        { path: "/log/why", component: lazy(() => import("~/routes/_app/why-qadha")) },
        { path: "/habits", component: Habits },
        { path: "/habits/new", component: lazy(() => import("~/routes/_app/habits/new")) },
        { path: "/habits/:habitId/edit", component: lazy(() => import("~/routes/_app/habits/edit")) },
        { path: "/habits/:habitId/schedule", component: lazy(() => import("~/routes/_app/habits/schedule")) },
        { path: "/habits/group/:groupId", component: lazy(() => import("~/routes/_app/habits/group")) },
        {
          path: "/history",
          component: () => (
            <QadhaGate>
              <History />
            </QadhaGate>
          ),
        },
        { path: "/history/:entryId", component: HistoryEntry },
        { path: "/settings", component: lazy(() => import("~/routes/_app/settings/index")) },
        { path: "/settings/data", component: lazy(() => import("~/routes/_app/settings/data")) },
        { path: "/settings/about", component: lazy(() => import("~/routes/_app/settings/about")) },
      ],
    },
    { path: "*404", component: NotFound },
  ],
})
