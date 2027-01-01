// @vitest-environment node
// The reminder migration on a real Postgres (PGlite), with Supabase's auth and vault stood in for.
import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"
import { readdirSync, readFileSync } from "node:fs"
import { beforeAll, beforeEach, describe, expect, test } from "vitest"

const DIR = "supabase/migrations"
const ME = "00000000-0000-0000-0000-000000000001"
const FRIEND = "00000000-0000-0000-0000-000000000002"
const GROUP = "00000000-0000-0000-0000-0000000000aa"
let db: PGlite
let next = 0

interface Person {
  user_id: string
  slot: string
  habits: { habit_id: string; name: string; ask: boolean; items_left: number | null }[]
  phones: { endpoint: string; locale: string; hide_names: boolean }[]
}

// 2027-01-04 is a Monday. WIB is UTC+7.
const wib = (time: string, day = "2027-01-04") => `${day}T${time}+07:00`

async function claim(now: string): Promise<Person[]> {
  const { rows } = await db.query<{ due: Person[] }>("SELECT claim_due_reminders($1) AS due", [now])
  return rows[0].due
}
const names = async (now: string, user = ME) => (await claim(now)).find((p) => p.user_id === user)?.habits.map((h) => h.name) ?? []

async function habit(name: string, extra: { kind?: string; target?: number; weekdays?: number[]; details?: object; group?: string } = {}) {
  const id = `10000000-0000-0000-0000-${String(++next).padStart(12, "0")}`
  await db.query(
    "INSERT INTO habits (id, user_id, name, kind, target, weekdays, details, group_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    [id, ME, name, extra.kind ?? "check", extra.target ?? null, extra.weekdays ?? [], extra.details ?? {}, extra.group ?? null]
  )
  return id
}

// Set "a week ago", so today's slots are after the last edit.
async function remind(id: string, times: string[] = ["07:00"], user = ME) {
  await db.query("INSERT INTO habit_reminders (habit_id, user_id, times) VALUES ($1, $2, $3)", [id, user, times])
  await edited(id, wib("00:00", "2026-12-28"))
}
async function edited(id: string, at: string) {
  await db.exec("ALTER TABLE habit_reminders DISABLE TRIGGER habit_reminders_touch")
  await db.query("UPDATE habit_reminders SET updated_at = $2 WHERE habit_id = $1", [id, at])
  await db.exec("ALTER TABLE habit_reminders ENABLE TRIGGER habit_reminders_touch")
}

async function as(user: string, sql: string, params: unknown[] = [], role = "authenticated") {
  await db.query("SELECT set_config('test.uid', $1, false)", [user])
  await db.exec(`SET ROLE ${role}`)
  try {
    return await db.query<Record<string, unknown>>(sql, params)
  } finally {
    await db.exec("RESET ROLE")
  }
}
const subscribe = (user: string, endpoint: string, locale = "id") =>
  as(user, "SELECT save_push_subscription($1, 'key', 'auth', $2, false)", [endpoint, locale])

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
    CREATE SCHEMA vault;
    CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
  `)
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(`${DIR}/${file}`, "utf8"))
  // Running the new one again must be harmless.
  await db.exec(readFileSync(`${DIR}/14_habit_reminders.sql`, "utf8"))
}, 60_000)

beforeEach(async () => {
  await db.exec("DELETE FROM auth.users; DELETE FROM profiles")
  await db.query("INSERT INTO auth.users (id) VALUES ($1), ($2)", [ME, FRIEND])
  await subscribe(ME, "https://push.example.com/me")
})

async function group() {
  await db.query("INSERT INTO habit_groups (id, name, created_by) VALUES ($1, 'Rumah', $2)", [GROUP, ME])
  await db.query("INSERT INTO habit_group_members (group_id, user_id) VALUES ($1, $2), ($1, $3)", [GROUP, ME, FRIEND])
  await subscribe(FRIEND, "https://push.example.com/friend", "en")
}

describe("when a reminder is due", () => {
  test("at its time, once, with the person's phones", async () => {
    await remind(await habit("Dzikir"))
    expect(await claim(wib("06:59"))).toEqual([])
    const [person] = await claim(wib("07:00:20"))
    expect(person.habits).toMatchObject([{ name: "Dzikir", ask: false, items_left: null }])
    expect(person.phones).toMatchObject([{ endpoint: "https://push.example.com/me", locale: "id", hide_names: false }])
    expect(await claim(wib("07:00:40"))).toEqual([])
    expect(await claim(wib("07:01"))).toEqual([])
    // and again the next day
    expect(await names(wib("07:00", "2027-01-05"))).toEqual(["Dzikir"])
  })

  test("up to 15 minutes late", async () => {
    await remind(await habit("Dzikir"))
    expect(await claim(wib("07:15"))).toEqual([])
    expect(await names(wib("07:14"))).toEqual(["Dzikir"])
  })

  test("habits at the same minute come together, and each of several times on its own", async () => {
    await remind(await habit("Dzikir"), ["07:00", "17:00"])
    await remind(await habit("Baca"), ["07:00"])
    expect(await names(wib("07:00"))).toEqual(["Dzikir", "Baca"])
    expect(await names(wib("17:00"))).toEqual(["Dzikir"])
  })

  test("not for a slot before the times were last changed", async () => {
    const id = await habit("Dzikir")
    await remind(id)
    await edited(id, wib("07:05"))
    expect(await claim(wib("07:06"))).toEqual([])
    expect(await names(wib("07:00", "2027-01-05"))).toEqual(["Dzikir"])
  })

  test("changing the times moves the edit time, saving the same ones does not", async () => {
    const id = await habit("Dzikir")
    await remind(id)
    const at = async () => (await db.query<{ updated_at: Date }>("SELECT updated_at FROM habit_reminders WHERE habit_id = $1", [id])).rows[0].updated_at.getTime()
    const before = await at()
    await as(ME, "UPDATE habit_reminders SET times = $2 WHERE habit_id = $1", [id, ["07:00"]])
    expect(await at()).toBe(before)
    await as(ME, "UPDATE habit_reminders SET times = $2 WHERE habit_id = $1", [id, ["08:00"]])
    expect(await at()).toBeGreaterThan(before)
  })

  test("in the person's timezone, with done and due by the WIB day", async () => {
    await db.query("INSERT INTO profiles (user_id, timezone) VALUES ($1, 'Asia/Jayapura')", [ME])
    const id = await habit("Dzikir")
    await remind(id)
    expect(await claim(wib("07:00"))).toEqual([])
    // 07:00 in Jayapura is 05:00 in WIB
    expect(await names(wib("05:00"))).toEqual(["Dzikir"])
  })

  test("a time just after midnight belongs to the WIB day of that moment", async () => {
    await db.query("INSERT INTO profiles (user_id, timezone) VALUES ($1, 'Asia/Makassar')", [ME])
    // 00:30 on Tuesday in Makassar is 23:30 on Monday in WIB
    const id = await habit("Dzikir", { weekdays: [1] })
    await remind(id, ["00:30"])
    expect(await names(wib("23:30"))).toEqual(["Dzikir"])
  })

  test("a run just after midnight still sends the slot from before it", async () => {
    await remind(await habit("Witir"), ["23:55"])
    expect(await names(wib("00:05", "2027-01-05"))).toEqual(["Witir"])
  })

  test("a timezone that does not exist counts as Jakarta", async () => {
    await db.query("INSERT INTO profiles (user_id, timezone) VALUES ($1, 'Nowhere/Nothing')", [ME])
    await remind(await habit("Dzikir"))
    expect(await names(wib("07:00"))).toEqual(["Dzikir"])
  })

  test("not on a day off, after it is paid off, or for a quit habit", async () => {
    await remind(await habit("Selasa", { weekdays: [2] }))
    await remind(await habit("Qadha", { details: { link: "qadha", paidOff: "2027-01-04" } }))
    await remind(await habit("Rokok", { kind: "quit" }))
    await remind(await habit("Senin", { weekdays: [1] }))
    expect(await names(wib("07:00"))).toEqual(["Senin"])
  })

  test("nothing for someone without a phone to send to", async () => {
    await db.exec("DELETE FROM push_subscriptions")
    await remind(await habit("Dzikir"))
    expect(await claim(wib("07:00"))).toEqual([])
  })

  test("the clock can ask without taking the slot", async () => {
    await remind(await habit("Dzikir"))
    const due = async (now: string) => (await db.query<{ due: boolean }>("SELECT reminders_due($1) AS due", [now])).rows[0].due
    expect(await due(wib("06:59"))).toBe(false)
    expect(await due(wib("07:00"))).toBe(true)
    expect(await names(wib("07:00"))).toEqual(["Dzikir"])
    expect(await due(wib("07:00"))).toBe(false)
  })
})

describe("what is still open", () => {
  const log = (id: string, value: number, table = "habit_logs", user = ME) =>
    db.query(`INSERT INTO ${table} (habit_id, user_id, day, value) VALUES ($1, $2, '2027-01-04', $3)`, [id, user, value])

  test("a tick, a count and a checklist are left out once done", async () => {
    const tick = await habit("Centang")
    const count = await habit("Baca", { kind: "count", target: 20 })
    const list = await habit("Dzikir", { details: { items: ["Pagi", "Petang", "Tidur"] } })
    for (const id of [tick, count, list]) await remind(id, ["07:00", "08:00"])
    await log(count, 10)
    await log(list, 0b001)
    const [person] = await claim(wib("07:00"))
    expect(person.habits.map((h) => [h.name, h.items_left])).toEqual([["Centang", null], ["Baca", null], ["Dzikir", 2]])
    await log(tick, 1)
    await db.exec("UPDATE habit_logs SET value = 20 WHERE value = 10; UPDATE habit_logs SET value = 7 WHERE value = 1 AND habit_id IN (SELECT id FROM habits WHERE name = 'Dzikir')")
    expect(await claim(wib("08:00"))).toEqual([])
  })

  test("a checklist with bits of its own counts those", async () => {
    const id = await habit("Dzikir", { details: { items: ["Petang", "Tidur"], bits: [1, 2] } })
    await remind(id)
    await log(id, 0b011)
    expect((await claim(wib("07:00")))[0].habits[0].items_left).toBe(1)
  })

  test("another app's habit is asked as a question", async () => {
    await remind(await habit("Olahraga", { details: { link: "workout" } }))
    expect((await claim(wib("07:00")))[0].habits[0].ask).toBe(true)
  })

  test("a shared habit done once for everyone, or by each member", async () => {
    await group()
    const once = await habit("Sapu", { group: GROUP })
    const each = await habit("Tilawah", { group: GROUP, details: { each: true } })
    for (const id of [once, each]) {
      await remind(id)
      await remind(id, ["07:00"], FRIEND)
    }
    await log(once, 1, "habit_logs", FRIEND)
    await log(each, 1, "habit_member_logs", FRIEND)
    expect(await claim(wib("07:00"))).toMatchObject([{ user_id: ME, habits: [{ name: "Tilawah" }] }])
  })

  test("a chore goes to its person, or to everyone when nobody has it", async () => {
    await group()
    const mine = await habit("Rumah", { kind: "tasks", group: GROUP, weekdays: [1], details: { chores: { "1": "Kamar mandi" }, who: { "1": FRIEND } } })
    const anyone = await habit("Dapur", { kind: "tasks", group: GROUP, weekdays: [1], details: { chores: { "1": "Cuci piring" } } })
    for (const id of [mine, anyone]) {
      await remind(id)
      await remind(id, ["07:00"], FRIEND)
    }
    const due = await claim(wib("07:00"))
    const of = (user: string) => due.find((p) => p.user_id === user)!.habits.map((h) => h.name)
    expect(of(ME)).toEqual(["Cuci piring"])
    expect(of(FRIEND)).toEqual(["Kamar mandi", "Cuci piring"])
  })

  test("someone who left the group gets nothing, and their chore is everyone's", async () => {
    await group()
    const id = await habit("Rumah", { kind: "tasks", group: GROUP, weekdays: [1], details: { chores: { "1": "Kamar mandi" }, who: { "1": FRIEND } } })
    await remind(id)
    await remind(id, ["07:00"], FRIEND)
    await db.query("DELETE FROM habit_group_members WHERE user_id = $1", [FRIEND])
    expect((await claim(wib("07:00"))).map((p) => p.user_id)).toEqual([ME])
  })
})

describe("who may do what", () => {
  test("only the sender may run the check or read the secret", async () => {
    await db.exec("INSERT INTO vault.decrypted_secrets VALUES ('reminder_secret', 's3cret')")
    for (const sql of ["SELECT claim_due_reminders()", "SELECT reminders_due()", "SELECT due_reminder_slots(now())", "SELECT check_reminder_secret('s3cret')"]) {
      await expect(as(ME, sql)).rejects.toThrow("permission denied")
      await expect(as("", sql, [], "anon")).rejects.toThrow("permission denied")
    }
    const check = async (secret: string) => (await as("", "SELECT check_reminder_secret($1) AS ok", [secret], "service_role")).rows[0].ok
    expect(await check("s3cret")).toBe(true)
    expect(await check("guess")).toBe(false)
    await as("", "SELECT claim_due_reminders()", [], "service_role")
  })

  test("people reach only their own reminders and phones", async () => {
    await remind(await habit("Dzikir"))
    expect((await as(FRIEND, "SELECT * FROM habit_reminders")).rows).toEqual([])
    expect((await as(FRIEND, "SELECT * FROM push_subscriptions")).rows).toEqual([])
    await expect(as(FRIEND, "INSERT INTO habit_reminders (habit_id, times) VALUES ($1, '{07:00}')", [`10000000-0000-0000-0000-${String(next).padStart(12, "0")}`])).rejects.toThrow("row-level security")
    await expect(as(FRIEND, "INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES ('https://push.example.com/x', 'k', 'a')")).rejects.toThrow("permission denied")
  })

  test("a phone moves to whoever is signed in on it, and a person keeps ten", async () => {
    await subscribe(FRIEND, "https://push.example.com/me")
    expect((await as(ME, "SELECT * FROM push_subscriptions")).rows).toEqual([])
    for (let i = 0; i < 12; i++) await subscribe(ME, `https://push.example.com/${i}`)
    expect((await as(ME, "SELECT * FROM push_subscriptions")).rows).toHaveLength(10)
  })

  test("only a push address on the internet is kept", async () => {
    for (const bad of ["http://push.example.com/a", "https://127.0.0.1/a", "https://localhost/a", "https://10.0.0.1:443/a", "https://user@push.example.com/a"]) {
      await expect(subscribe(ME, bad)).rejects.toThrow("check constraint")
    }
  })

  test("removing a habit or an account removes its reminders and phones", async () => {
    await remind(await habit("Dzikir"))
    await db.query("DELETE FROM auth.users WHERE id = $1", [ME])
    const count = async (table: string) => Number((await db.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`)).rows[0].n)
    expect(await count("habit_reminders")).toBe(0)
    expect(await count("push_subscriptions")).toBe(0)
  })
})
