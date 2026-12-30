import { createSignal, Errored, lazy, Loading, onSettled, Show } from "solid-js"
import { render } from "@solidjs/web"
import { ErrorScreen, LoadingScreen } from "~/components/screens"
import { initAnalytics } from "~/lib/analytics"
import { registerWorker } from "~/lib/app-update"
import { registerInstallPrompt } from "~/lib/install-prompt"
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
initAnalytics()
registerWorker()
registerInstallPrompt()
