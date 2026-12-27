import { registerSW } from "virtual:pwa-register"
import { t } from "~/lib/i18n"

// A new deploy waits (registerType "prompt") until the user taps Reload, so the page never swaps
// builds under an in-progress log. Where nothing can be in progress it is applied at once: before the
// first touch or key after loading, and on the 404 page, which may simply be newer than this build.
let apply: (() => void) | undefined
let onNotFound = false
let touched = false

export function registerWorker() {
  if (import.meta.env.DEV) return
  for (const event of ["pointerdown", "keydown"]) {
    window.addEventListener(event, () => (touched = true), { capture: true, once: true, passive: true })
  }
  const update = registerSW({
    // The browser itself only looks for a new deploy when a page loads, and an installed app or an
    // open tab can go days without that.
    onRegisteredSW(_url, registration) {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") return
        registration?.update().catch(() => {
          // offline: looks again next time
        })
      })
    },
    onNeedRefresh() {
      apply = () => void update(true)
      if (onNotFound || !touched) return apply()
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
