// PostHog analytics, kept deliberately light: it answers "do other people use this, and do they come
// back?". No user id, no habit data, no names; events carry only a name and a few fixed labels.
//
// posthog-js is a dynamic import, so it is its own chunk: never in the main bundle, and fetched only
// after the page has loaded and the browser is idle. Off unless VITE_POSTHOG_KEY is set (so dev,
// previews and forks send nothing). The owner can opt a device out by opening the app once with
// ?analytics=off (and back in with ?analytics=on).
const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || "https://us.i.posthog.com"
export const OPT_OUT_KEY = "qadha_analytics_off"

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

type Props = Record<string, string | number>
type Client = typeof import("posthog-js").default

let active = false
let client: Client | undefined
// Events fired before posthog-js has loaded wait here, then flush.
let queue: Array<[string, Props | undefined]> = []

// Called once at startup.
export function initAnalytics() {
  if (!KEY || import.meta.env.DEV || applyOptOutParam(window.location.search)) return
  active = true
  const load = async () => {
    try {
      const { default: posthog } = await import("posthog-js")
      posthog.init(KEY, {
        api_host: HOST,
        // Pageviews on route changes too; the query string and hash are stripped below.
        capture_pageview: "history_change",
        capture_pageleave: false,
        autocapture: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_external_dependency_loading: true,
        respect_dnt: true,
        ip: false,
        advanced_disable_flags: true,
        // Anonymous events only: no person profiles, and nothing but localStorage is written.
        person_profiles: "identified_only",
        persistence: "localStorage",
        // Paths only: the query string can carry auth codes.
        before_send: (event) => {
          if (event?.properties) {
            for (const k of ["$current_url", "$referrer"] as const) {
              const v = event.properties[k]
              if (typeof v === "string") event.properties[k] = v.split(/[?#]/)[0]
            }
          }
          return event
        },
      })
      client = posthog
      const pending = queue
      queue = []
      pending.forEach(([name, props]) => posthog.capture(name, props))
    } catch {
      // offline or blocked: analytics is optional, so drop quietly
      queue = []
      active = false
    }
  }
  const afterLoad = () => ("requestIdleCallback" in window ? requestIdleCallback(() => void load(), { timeout: 4000 }) : setTimeout(() => void load(), 2000))
  if (document.readyState === "complete") afterLoad()
  else window.addEventListener("load", afterLoad, { once: true })

  // standalone = opened from the home screen, i.e. an installed, returning user
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
  track("app_open", { display_mode: standalone ? "standalone" : "browser" })
  window.addEventListener("appinstalled", () => track("pwa_install"))
}

// Events are named, never carry user data.
export function track(name: string, props?: Props) {
  if (!active) return
  if (client) client.capture(name, props)
  else queue.push([name, props])
}
