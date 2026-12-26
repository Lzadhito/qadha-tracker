import { createSignal, Errored, lazy, Loading, onSettled, Show } from "solid-js"
import { render } from "@solidjs/web"
import { registerSW } from "virtual:pwa-register"
import { ErrorScreen, LoadingScreen } from "~/components/screens"
import { t } from "~/lib/i18n"
import { Router } from "~/router"
import "./app.css"

const Toaster = lazy(() => import("~/components/ui/toaster").then((m) => ({ default: m.Toaster })))

// Toasts only ever follow a user action or a failed sync, so they load after first paint.
function DeferredToaster() {
  const [ready, setReady] = createSignal(false)
  onSettled(() => void setReady(true))
  return (
    <Show when={ready()}>
      <Loading>
        <Toaster />
      </Loading>
    </Show>
  )
}

// A new deploy waits (registerType "prompt") until the user taps Reload, so the page never swaps
// builds under an in-progress log.
function registerWorker() {
  if (import.meta.env.DEV) return
  const update = registerSW({
    onNeedRefresh() {
      import("solid-sonner").then(({ toast }) =>
        toast(t("common.updateAvailable"), {
          duration: Infinity,
          action: { label: t("common.reload"), onClick: () => update(true) },
        })
      )
    },
  })
}

render(
  () => (
    <>
      <Router>
        {(props) => (
          <Errored fallback={(error) => <ErrorScreen error={error()} />}>
            <Loading fallback={<LoadingScreen />}>{props.children}</Loading>
          </Errored>
        )}
      </Router>
      <DeferredToaster />
    </>
  ),
  document.getElementById("app")!
)
registerWorker()
