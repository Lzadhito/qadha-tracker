import { registerSW } from "virtual:pwa-register"
import { t } from "~/lib/i18n"

// A new deploy waits (registerType "prompt") until the user taps Reload, so the page never swaps
// builds under an in-progress log. The 404 page is the exception: nothing is in progress there, and
// the page may simply be newer than this build.
let apply: (() => void) | undefined
let onNotFound = false

export function registerWorker() {
  if (import.meta.env.DEV) return
  const update = registerSW({
    onNeedRefresh() {
      apply = () => void update(true)
      if (onNotFound) return apply()
      import("solid-sonner").then(({ toast }) =>
        toast(t("common.updateAvailable"), {
          duration: Infinity,
          action: { label: t("common.reload"), onClick: () => apply?.() },
        })
      )
    },
  })
}

// While the 404 page is shown, a waiting deploy is applied at once. Returns the way out.
export function updateWhileNotFound(): () => void {
  onNotFound = true
  apply?.()
  return () => {
    onNotFound = false
  }
}
