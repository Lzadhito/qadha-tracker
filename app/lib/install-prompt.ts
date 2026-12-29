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

// The toaster only shows on the signed-in home screen, never on the landing or sign-in pages. The
// browser event can arrive before or after home mounts, so the offer waits for both.
let home = false
let shown = false
let offer: (() => void) | undefined

function tryShow() {
  if (!home || shown || !offer) return
  shown = true
  const run = offer
  setTimeout(() => {
    if (home) run()
    else shown = false // left home during the delay: offer again next visit
  }, SHOW_DELAY_MS)
}

// Called by the home screen when it mounts. Returns the cleanup for when it unmounts.
export function offerInstall(): () => void {
  home = true
  tryShow()
  return () => {
    home = false
  }
}

// Called once at startup: listens for the install event and decides which variant to offer.
export function registerInstallPrompt() {
  if (import.meta.env.DEV || isStandalone() || dismissed()) return

  if (isIosSafari(navigator.userAgent, isStandalone())) {
    offer = () => void show({ description: t("install.ios") })
    tryShow()
    return
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    const event = e as InstallEvent
    offer = () =>
      void show({
        description: t("install.android"),
        action: {
          label: t("install.install"),
          onClick: () => {
            void event.prompt()
            void event.userChoice.then(remember)
          },
        },
      })
    tryShow()
  })
  window.addEventListener("appinstalled", remember)
}
