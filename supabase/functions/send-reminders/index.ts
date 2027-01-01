// Sends Web Push notifications. Three requests:
//   POST with the clock's secret: send every reminder that is due (supabase/setup/reminders_cron.sql)
//   GET: the public push key, which a browser needs to subscribe
//   POST { test: <subscription>, delay?, locale? }: a fixed test message to the asking phone
// Needs the secrets VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, and no JWT check (see config.toml).
import { createClient } from "npm:@supabase/supabase-js@2"
import webpush from "npm:web-push@3.6.7"
import { isPushService, notice, testNotice, type DueHabit, type Notice } from "./messages.ts"

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined

interface Subscription {
  endpoint: string
  p256dh: string
  auth: string
}

interface Due {
  slot: string
  habits: DueHabit[]
  phones: (Subscription & { locale: "id" | "en"; hide_names: boolean })[]
}

const env = (name: string) => Deno.env.get(name) ?? ""
// A reminder that could not be delivered within an hour is dropped, not shown at noon.
const TTL_SECONDS = 3600
const MAX_DELAY_SECONDS = 30
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" }

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })

function database() {
  const keys = env("SUPABASE_SECRET_KEYS")
  const key = keys ? Object.values(JSON.parse(keys) as Record<string, string>)[0] : env("SUPABASE_SERVICE_ROLE_KEY")
  return createClient(env("SUPABASE_URL"), key, { auth: { persistSession: false } })
}

// The status the push service answered with; 0 when it could not be reached.
async function push(to: Subscription, message: Notice): Promise<number> {
  try {
    const request = webpush.generateRequestDetails(
      { endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } },
      JSON.stringify(message),
      {
        TTL: TTL_SECONDS,
        urgency: "high",
        vapidDetails: {
          subject: env("VAPID_SUBJECT") || "https://istiqamah.lzadhito.com",
          publicKey: env("VAPID_PUBLIC_KEY"),
          privateKey: env("VAPID_PRIVATE_KEY"),
        },
      }
    )
    const response = await fetch(request.endpoint, {
      method: request.method,
      headers: request.headers as unknown as Record<string, string>,
      body: request.body ? new Uint8Array(request.body) : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    })
    await response.body?.cancel()
    return response.status
  } catch (error) {
    console.error("push failed", error instanceof Error ? error.message : error)
    return 0
  }
}

async function sendDue(): Promise<Response> {
  const supabase = database()
  const { data, error } = await supabase.rpc("claim_due_reminders")
  if (error) {
    console.error("claim_due_reminders", error.message)
    return json({ error: "database" }, 500)
  }
  const results = await Promise.all(
    (data as Due[]).flatMap((person) =>
      person.phones.map(async (phone) => ({
        endpoint: phone.endpoint,
        status: await push(phone, notice(person.habits, phone.locale, phone.hide_names, person.slot)),
      }))
    )
  )
  // The push service says this phone is gone for good.
  const gone = results.filter((r) => r.status === 404 || r.status === 410).map((r) => r.endpoint)
  if (gone.length > 0) await supabase.from("push_subscriptions").delete().in("endpoint", gone)
  const sent = results.filter((r) => r.status >= 200 && r.status < 300).length
  const failed = results.length - sent - gone.length
  if (failed > 0) console.error("not delivered", results.map((r) => r.status).join(","))
  return json({ sent, gone: gone.length, failed })
}

async function sendTest(body: { test: unknown; delay?: unknown; locale?: unknown }): Promise<Response> {
  const sub = body.test as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null
  const { endpoint, keys } = sub ?? {}
  if (typeof endpoint !== "string" || !isPushService(endpoint) || typeof keys?.p256dh !== "string" || typeof keys.auth !== "string") {
    return json({ error: "not a push subscription" }, 400)
  }
  const to = { endpoint, p256dh: keys.p256dh, auth: keys.auth }
  const message = testNotice(body.locale === "en" ? "en" : "id")
  const delay = Math.min(Math.max(Number(body.delay) || 0, 0), MAX_DELAY_SECONDS)
  if (delay === 0) {
    const status = await push(to, message)
    return json({ status }, status >= 200 && status < 300 ? 200 : 502)
  }
  // Answer now, so the person can close the app and lock the phone before it arrives.
  const later = new Promise((resolve) => setTimeout(resolve, delay * 1000)).then(() => push(to, message))
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(later)
  return json({ delay }, 202)
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: CORS })
  if (request.method === "GET") return json({ publicKey: env("VAPID_PUBLIC_KEY") })
  if (request.method !== "POST") return json({ error: "method" }, 405)

  const secret = request.headers.get("x-reminder-secret")
  if (secret) {
    const { data, error } = await database().rpc("check_reminder_secret", { p_secret: secret })
    if (error) console.error("check_reminder_secret", error.message)
    return data === true ? sendDue() : json({ error: "not allowed" }, 401)
  }
  const body = await request.json().catch(() => null)
  return body?.test ? sendTest(body) : json({ error: "not allowed" }, 401)
})
