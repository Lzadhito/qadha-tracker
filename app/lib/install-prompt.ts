import { t } from "~/lib/i18n"

// "Add to home screen" toaster. Chrome/Android hands us beforeinstallprompt, which we hold until the
// user taps Install. iOS Safari has no such event, so there we only show the manual steps.
// Dismissal is remembered, so it never nags twice.
export const DISMISS_KEY = "qadha_install_dismissed"
const DISMISS_DAYS = 30
const SHOW_DELAY_MS = 4000

interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export function isIosSafari(ua: string, standalone: boolean): boolean {
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && "ontouchend" in document)
  const safari = /safari/i.test(ua) && !/crios|fxios|edgios|opios|chrome/i.test(ua)
  return ios && safari && !standalone
}

export function isDismissed(raw: string | null, now = Date.now()): boolean {
  const at = Number(raw)
  return Number.isFinite(at) && at > 0 && now - at < DISMISS_DAYS * 86_400_000
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
}

function remember() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    // storage blocked: it may show again next visit
  }
}

function dismissed(): boolean {
  try {
    return isDismissed(localStorage.getItem(DISMISS_KEY))
  } catch {
    return false
  }
}

async function show(options: { description?: string; action?: { label: string; onClick: () => void } }) {
  const { toast } = await import("solid-sonner")
  toast(t("install.title"), {
    ...options,
    duration: Infinity,
    onDismiss: remember,
    cancel: { label: t("install.notNow"), onClick: remember },
  })
}

export function registerInstallPrompt() {
  if (import.meta.env.DEV || isStandalone() || dismissed()) return

  if (isIosSafari(navigator.userAgent, isStandalone())) {
    setTimeout(() => void show({ description: t("install.ios") }), SHOW_DELAY_MS)
    return
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    const event = e as InstallEvent
    setTimeout(
      () =>
        void show({
          description: t("install.android"),
          action: {
            label: t("install.install"),
            onClick: () => {
              void event.prompt()
              void event.userChoice.then(remember)
            },
          },
        }),
      SHOW_DELAY_MS
    )
  })
  window.addEventListener("appinstalled", remember)
}
