// Umami analytics (cookieless, ~2 KB script), kept deliberately light: it answers "do other people use
// this, and do they come back?". No user id, no habit data, no names; events carry only a name.
//
// Off unless VITE_UMAMI_WEBSITE_ID is set (so dev, previews and forks send nothing). The owner can
// opt a device out by opening the app once with ?analytics=off (and back in with ?analytics=on).
const WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID as string | undefined
const SCRIPT_URL = (import.meta.env.VITE_UMAMI_SCRIPT_URL as string | undefined) || "https://cloud.umami.is/script.js"
export const OPT_OUT_KEY = "qadha_analytics_off"

declare global {
  interface Window {
    umami?: { track(name: string, data?: Record<string, string | number>): void }
  }
}

export function isOptedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1"
  } catch {
    return false
  }
}

// Reads ?analytics=off|on from the URL and stores it; returns the resulting opt-out state.
export function applyOptOutParam(search: string): boolean {
  const value = new URLSearchParams(search).get("analytics")
  try {
    if (value === "off") localStorage.setItem(OPT_OUT_KEY, "1")
    else if (value === "on") localStorage.removeItem(OPT_OUT_KEY)
  } catch {
    // storage blocked: the flag simply isn't remembered
  }
  return value === "off" ? true : value === "on" ? false : isOptedOut()
}

let active = false
// Events fired before the script has loaded wait here, then flush on load.
let queue: Array<[string, Record<string, string | number> | undefined]> = []

// Called once at startup. The script loads only after the page's own load event plus an idle moment,
// so it never competes with the app. It tracks page views by itself, including route changes.
export function initAnalytics() {
  if (!WEBSITE_ID || import.meta.env.DEV || applyOptOutParam(window.location.search)) return
  active = true
  const load = () => {
    const script = document.createElement("script")
    script.defer = true
    script.src = SCRIPT_URL
    script.dataset.websiteId = WEBSITE_ID
    // Paths only: the query string can carry auth codes.
    script.dataset.excludeSearch = "true"
    script.dataset.excludeHash = "true"
    script.onload = () => {
      const pending = queue
      queue = []
      pending.forEach(([name, data]) => window.umami?.track(name, data))
    }
    document.head.appendChild(script)
  }
  const afterLoad = () => ("requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 4000 }) : setTimeout(load, 2000))
  if (document.readyState === "complete") afterLoad()
  else window.addEventListener("load", afterLoad, { once: true })

  // standalone = opened from the home screen, i.e. an installed, returning user
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
  track("app_open", { display_mode: standalone ? "standalone" : "browser" })
  window.addEventListener("appinstalled", () => track("pwa_install"))
}

// Events are named, never carry user data.
export function track(name: string, data?: Record<string, string | number>) {
  if (!active) return
  if (window.umami) window.umami.track(name, data)
  else queue.push([name, data])
}
