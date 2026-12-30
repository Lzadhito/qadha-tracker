// Google Analytics 4, kept deliberately light: it answers "do other people use this, and do they come
// back?". No user id, no habit data, no names; events carry only a name and, for page views, the path.
//
// Off unless VITE_GA_MEASUREMENT_ID is set (so dev, previews and forks send nothing). The owner can
// opt a device out by opening the app once with ?analytics=off (and back in with ?analytics=on).
const ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined
export const OPT_OUT_KEY = "qadha_analytics_off"

declare global {
  interface Window {
    dataLayer?: unknown[]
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

function gtag(..._args: unknown[]) {
  // gtag.js only understands the real `arguments` object, not an array
  // eslint-disable-next-line prefer-rest-params
  ;(window.dataLayer ??= []).push(arguments)
}

// Called once at startup. Loads gtag.js after first paint so it never competes with the app itself.
export function initAnalytics() {
  if (!ID || import.meta.env.DEV || applyOptOutParam(window.location.search)) return
  active = true
  const load = () => {
    gtag("js", new Date())
    // Page views are sent by hand on each route change, because this is a single-page app.
    gtag("config", ID, { send_page_view: false, allow_google_signals: false })
    const script = document.createElement("script")
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ID)}`
    document.head.appendChild(script)
    // standalone = opened from the home screen, i.e. an installed, returning user
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
    track("app_open", { display_mode: standalone ? "standalone" : "browser" })
  }
  if ("requestIdleCallback" in window) requestIdleCallback(load, { timeout: 3000 })
  else setTimeout(load, 1500)
  window.addEventListener("appinstalled", () => track("pwa_install"))
}

export function trackPage(path: string) {
  track("page_view", { page_path: path, page_location: window.location.origin + path })
}

// Events are named, never carry user data.
export function track(name: string, params?: Record<string, string | number>) {
  if (!active) return
  gtag("event", name, params)
}
