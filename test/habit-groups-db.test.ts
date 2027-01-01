// @vitest-environment node
// Who can read and change what in a shared group, on a real Postgres (PGlite). The browser tests'
// stand-in for Supabase ignores access rules, so they are checked here.
import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"
import { readdirSync, readFileSync } from "node:fs"
import { beforeAll, beforeEach, describe, expect, test } from "vitest"

const DIR = "supabase/migrations"
const MIGRATION = "15_habit_group_safety.sql"
const [ME, FRIEND, THIRD, STRANGER] = [1, 2, 3, 4].map((n) => `00000000-0000-0000-0000-00000000000${n}`)
const GROUP = "00000000-0000-0000-0000-0000000000aa"
const HABIT = "10000000-0000-0000-0000-000000000001"
const ONCE = "10000000-0000-0000-0000-000000000002"
let db: PGlite

const run = async (sql: string, params: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, params)).rows

async function as(user: string, sql: string, params: unknown[] = []) {
  await db.query("SELECT set_config('test.uid', $1, false)", [user])
  await db.exec("SET ROLE authenticated")
  try {
    return await run(sql, params)
  } finally {
    await db.exec("RESET ROLE")
  }
}

// A WIB day, `ago` days before today.
const day = (ago: number) => new Date(Date.now() + 7 * 3_600_000 - ago * 86_400_000).toISOString().slice(0, 10)

const SAVE = `INSERT INTO habits (id, user_id, name, kind, group_id, details) VALUES ($1, $2, $3, 'check', $4, $5)
  ON CONFLICT (id) DO UPDATE SET name = excluded.name, group_id = excluded.group_id, details = excluded.details`
const save = (user: string, id: string, group: string | null, details: object = {}) => as(user, SAVE, [id, user, "Quran", group, details])
const tick = (user: string, table: "habit_logs" | "habit_member_logs", habit: string, on: string) =>
  run(`INSERT INTO ${table} (habit_id, user_id, day, value) VALUES ($1, $2, $3, 1)`, [habit, user, on])
const days = async (user: string, table: string, habit: string) =>
  (await as(user, `SELECT day::text AS day FROM ${table} WHERE habit_id = $1 ORDER BY day`, [habit])).map((r) => r.day)
const sharedAgo = (habit: string, ago: number) => run("SELECT set_config('app.shared_since', '', false)").then(async () => {
  await db.exec("ALTER TABLE habits DISABLE TRIGGER habits_shared_since")
  await run("UPDATE habits SET shared_since = $2 WHERE id = $1", [habit, day(ago)])
  await db.exec("ALTER TABLE habits ENABLE TRIGGER habits_shared_since")
})

const migrations = () => readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()
const apply = (db: PGlite, file: string) => db.exec(readFileSync(`${DIR}/${file}`, "utf8"))

// A database as Supabase gives it, with the migrations before this one
async function before() {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
    CREATE SCHEMA vault;
    CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
  `)
  for (const file of migrations().filter((f) => f < MIGRATION)) await apply(db, file)
  return db
}

beforeAll(async () => {
  db = await before()
  for (const file of migrations().filter((f) => f >= MIGRATION)) await apply(db, file)
  await apply(db, MIGRATION) // running it again must be harmless
}, 60_000)

test("moves the notes and dates the sharing of habits that are already there", async () => {
  const old = await before()
  await old.query("INSERT INTO auth.users (id) VALUES ($1)", [ME])
  await old.query("INSERT INTO habit_groups (id, name, created_by) VALUES ($1, 'Rumah', $2)", [GROUP, ME])
  await old.query("INSERT INTO habits (id, user_id, name, kind, group_id, details) VALUES ($1, $2, 'Quran', 'check', $3, $4)", [HABIT, ME, GROUP, { note: "hi", each: true }])
  await apply(old, MIGRATION)
  expect((await old.query("SELECT details, shared_since::text AS since FROM habits")).rows).toEqual([{ details: { each: true }, since: day(0) }])
  expect((await old.query("SELECT body FROM habit_notes")).rows).toEqual([{ body: "hi" }])
}, 60_000)

beforeEach(async () => {
  await db.exec("DELETE FROM auth.users")
  await run("INSERT INTO auth.users (id) VALUES ($1), ($2), ($3), ($4)", [ME, FRIEND, THIRD, STRANGER])
  await run("INSERT INTO habit_groups (id, name, created_by, invite_code) VALUES ($1, 'Rumah', $2, 'ABCD1234')", [GROUP, ME])
  await run("INSERT INTO habit_group_members (group_id, user_id, joined_at) VALUES ($1, $2, '2026-01-01'), ($1, $3, '2026-01-02')", [GROUP, ME, FRIEND])
})

describe("notes to yourself", () => {
  test("are kept apart from the habit a group reads", async () => {
    await save(ME, HABIT, GROUP, { each: true, note: "keep going", noteSeen: true })
    expect(await as(FRIEND, "SELECT details FROM habits")).toEqual([{ details: { each: true } }])
    expect(await as(FRIEND, "SELECT * FROM habit_notes")).toEqual([])
    expect(await as(ME, "SELECT body, seen FROM habit_notes")).toEqual([{ body: "keep going", seen: true }])
    // A save without a note leaves it; an empty one clears it
    await save(ME, HABIT, GROUP, { each: true })
    expect(await as(ME, "SELECT body FROM habit_notes")).toEqual([{ body: "keep going" }])
    await save(ME, HABIT, GROUP, { note: "" })
    expect(await as(ME, "SELECT body FROM habit_notes")).toEqual([{ body: "" }])
  })

  test("cannot be planted on someone else's habit", async () => {
    await save(ME, HABIT, GROUP)
    await expect(save(FRIEND, HABIT, GROUP, { note: "hi" })).rejects.toThrow(/row-level security/)
    expect(await run("SELECT * FROM habit_notes")).toEqual([])
  })
})

describe("days of a shared habit", () => {
  beforeEach(async () => {
    await save(ME, HABIT, GROUP, { each: true })
    await save(ME, ONCE, GROUP)
    for (const ago of [40, 31, 30, 6, 0]) {
      await tick(ME, "habit_member_logs", HABIT, day(ago))
      await tick(ME, "habit_logs", ONCE, day(ago))
    }
  })

  test("are shared from the day the habit was", async () => {
    expect(await days(FRIEND, "habit_member_logs", HABIT)).toEqual([day(0)])
    expect(await days(FRIEND, "habit_logs", ONCE)).toEqual([day(0)])
    expect(await days(ME, "habit_logs", ONCE)).toHaveLength(5)
    expect(await days(ME, "habit_member_logs", HABIT)).toHaveLength(5)
  })

  test("go back 31 days at most", async () => {
    await sharedAgo(HABIT, 100)
    expect(await days(FRIEND, "habit_member_logs", HABIT)).toEqual([day(30), day(6), day(0)])
  })

  test("before that cannot be written or removed by a member", async () => {
    await expect(as(FRIEND, "INSERT INTO habit_logs (habit_id, user_id, day, value) VALUES ($1, $2, $3, 1)", [ONCE, FRIEND, day(3)])).rejects.toThrow(/row-level security/)
    await as(FRIEND, "DELETE FROM habit_logs WHERE habit_id = $1", [ONCE])
    expect(await days(ME, "habit_logs", ONCE)).toHaveLength(4)
  })

  test("of others are closed once the habit is no longer shared", async () => {
    await tick(FRIEND, "habit_member_logs", HABIT, day(0))
    await save(ME, HABIT, null)
    expect(await days(FRIEND, "habit_member_logs", HABIT)).toEqual([day(0)])
    expect(await as(ME, "SELECT user_id FROM habit_member_logs WHERE user_id = $1", [FRIEND])).toEqual([])
    expect(await run("SELECT shared_since FROM habits WHERE id = $1", [HABIT])).toEqual([{ shared_since: null }])
  })

  test("are closed to people outside the group", async () => {
    expect(await days(STRANGER, "habit_member_logs", HABIT)).toEqual([])
    expect(await days(STRANGER, "habit_logs", ONCE)).toEqual([])
  })
})

describe("leaving a group", () => {
  beforeEach(async () => {
    await save(ME, HABIT, GROUP, { each: true, note: "mine" })
    await save(ME, ONCE, GROUP)
    await tick(ME, "habit_member_logs", HABIT, day(0))
    await tick(FRIEND, "habit_member_logs", HABIT, day(0))
    await tick(FRIEND, "habit_logs", ONCE, day(0))
  })

  test("keeps my habits with me and gives the others a copy with their days", async () => {
    await as(ME, "SELECT leave_habit_group($1)", [GROUP])

    const mine = await as(ME, "SELECT id, group_id FROM habits")
    expect(mine.map((h) => h.group_id)).toEqual([null, null])
    expect(await as(ME, "SELECT * FROM habit_groups")).toEqual([])
    expect(await as(ME, "SELECT user_id FROM habit_member_logs")).toEqual([{ user_id: ME }])

    const theirs = await as(FRIEND, "SELECT id, user_id, group_id, details, shared_since::text AS since FROM habits ORDER BY details::text")
    expect(theirs).toHaveLength(2)
    expect(theirs.every((h) => h.user_id === FRIEND && h.group_id === GROUP && h.id !== HABIT && h.id !== ONCE)).toBe(true)
    expect(theirs.every((h) => h.since === day(0))).toBe(true)
    expect(await as(FRIEND, "SELECT user_id FROM habit_member_logs")).toEqual([{ user_id: FRIEND }])
    expect(await as(FRIEND, "SELECT user_id FROM habit_logs")).toEqual([{ user_id: FRIEND }])
    // The group is theirs now
    expect(await run("SELECT created_by FROM habit_groups")).toEqual([{ created_by: FRIEND }])
  })

  test("shows nothing of the group afterwards", async () => {
    await as(FRIEND, "SELECT leave_habit_group($1)", [GROUP])
    for (const table of ["habits", "habit_groups", "habit_group_members", "habit_logs", "habit_notes"]) {
      expect(await as(FRIEND, `SELECT * FROM ${table}`)).toEqual([])
    }
    expect(await as(FRIEND, "SELECT user_id FROM habit_member_logs")).toEqual([{ user_id: FRIEND }])
  })

  test("of the last person ends the group and keeps the habits", async () => {
    await as(FRIEND, "SELECT leave_habit_group($1)", [GROUP])
    await as(ME, "SELECT leave_habit_group($1)", [GROUP])
    expect(await run("SELECT * FROM habit_groups")).toEqual([])
    expect(await as(ME, "SELECT id FROM habits")).toHaveLength(2)
  })

  test("only happens through the function", async () => {
    await as(FRIEND, "DELETE FROM habit_group_members WHERE user_id = $1", [FRIEND])
    expect(await run("SELECT * FROM habit_group_members")).toHaveLength(2)
    await expect(as(STRANGER, "SELECT drop_habit_group_member($1, $2)", [GROUP, FRIEND])).rejects.toThrow(/permission denied/)
  })
})

describe("the creator", () => {
  test("alone removes members, which changes the code", async () => {
    await expect(as(FRIEND, "SELECT remove_habit_group_member($1, $2)", [GROUP, ME])).rejects.toThrow(/not allowed/)
    await as(ME, "SELECT remove_habit_group_member($1, $2)", [GROUP, FRIEND])
    expect(await run("SELECT user_id FROM habit_group_members")).toEqual([{ user_id: ME }])
    await expect(as(FRIEND, "SELECT join_habit_group('ABCD1234')")).rejects.toThrow(/not found/)
  })

  test("alone makes a new code", async () => {
    await expect(as(FRIEND, "SELECT new_invite_code($1)", [GROUP])).rejects.toThrow(/not allowed/)
    const [{ code }] = await as(ME, "SELECT new_invite_code($1) AS code", [GROUP])
    expect(code).toMatch(/^[0-9A-F]{8}$/)
    expect(code).not.toBe("ABCD1234")
  })
})

test("a group holds 10 people", async () => {
  for (let n = 10; n < 18; n++) {
    const id = `00000000-0000-0000-0000-0000000000${n}`
    await run("INSERT INTO auth.users (id) VALUES ($1)", [id])
    await as(id, "SELECT join_habit_group('abcd1234')")
  }
  await expect(as(STRANGER, "SELECT join_habit_group('ABCD1234')")).rejects.toThrow(/full/)
  // Someone already in is not turned away
  await as(FRIEND, "SELECT join_habit_group('ABCD1234')")
})

test("a name belongs to one group", async () => {
  await as(ME, "SELECT set_habit_member_name('Dito')")
  const [{ id }] = await as(THIRD, "INSERT INTO habit_groups (name) VALUES ('Teman') RETURNING id")
  await as(THIRD, "INSERT INTO habit_group_members (group_id) VALUES ($1)", [id])
  await as(ME, "SELECT join_habit_group(invite_code) FROM (SELECT $1::text AS invite_code) c", [(await run("SELECT invite_code FROM habit_groups WHERE id = $1", [id]))[0].invite_code])
  await as(ME, "SELECT set_habit_member_name('D')")
  expect(await run("SELECT name FROM habit_group_members WHERE user_id = $1 ORDER BY name", [ME])).toEqual([{ name: "D" }, { name: "Dito" }])
})

test("a member can tick today's shared mark over the owner's", async () => {
  await save(ME, ONCE, GROUP)
  await tick(ME, "habit_logs", ONCE, day(0))
  await as(FRIEND, "INSERT INTO habit_logs (habit_id, user_id, day, value) VALUES ($1, $2, $3, 0) ON CONFLICT (habit_id, day) DO UPDATE SET user_id = excluded.user_id, value = excluded.value", [ONCE, FRIEND, day(0)])
  expect(await run("SELECT user_id, value FROM habit_logs")).toEqual([{ user_id: FRIEND, value: 0 }])
})

describe("an invite link", () => {
  const preview = async (code: string) => {
    await db.exec("SET ROLE anon")
    try {
      return (await run("SELECT habit_invite_preview($1) AS p", [code]))[0].p
    } finally {
      await db.exec("RESET ROLE")
    }
  }

  test("shows the group and its shared habits to whoever has the code, and nothing more", async () => {
    await as(ME, "SELECT set_habit_member_name('Rani')")
    await save(ME, HABIT, GROUP, { note: "private", items: ["a"] })
    await save(ME, ONCE, null)
    expect(await preview("abcd1234")).toEqual({ name: "Rumah", inviter: "Rani", count: 2, habits: [{ name: "Quran", kind: "check", target: null, unit: null }] })
    expect(await preview("WRONG")).toBeNull()
  })

  test("a name can be changed in one group, by its owner", async () => {
    await as(FRIEND, "SELECT set_habit_group_name($1, 'Fajar')", [GROUP])
    await as(STRANGER, "SELECT set_habit_group_name($1, 'X')", [GROUP])
    expect(await run("SELECT user_id, name FROM habit_group_members WHERE name IS NOT NULL")).toEqual([{ user_id: FRIEND, name: "Fajar" }])
  })
})

describe("cheers", () => {
  const cheer = (from: string, to: string, on = day(0)) =>
    as(from, "INSERT INTO habit_cheers (habit_id, day, from_user, to_user) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [HABIT, on, from, to])
  beforeEach(() => save(ME, HABIT, GROUP, { each: true }))

  test("go once a day to a friend in the group, and only the two see them", async () => {
    await cheer(ME, FRIEND)
    await cheer(ME, FRIEND)
    expect(await as(FRIEND, "SELECT from_user FROM habit_cheers")).toEqual([{ from_user: ME }])
    expect(await as(ME, "SELECT to_user FROM habit_cheers")).toHaveLength(1)
    expect(await as(STRANGER, "SELECT * FROM habit_cheers")).toEqual([])
  })

  test("cannot come from outside the group, go outside it, be old or be in another's name", async () => {
    await expect(cheer(STRANGER, ME)).rejects.toThrow(/row-level security/)
    await expect(cheer(ME, STRANGER)).rejects.toThrow(/row-level security/)
    await expect(cheer(ME, FRIEND, day(3))).rejects.toThrow(/row-level security/)
    await expect(as(FRIEND, "INSERT INTO habit_cheers (habit_id, day, from_user, to_user) VALUES ($1, $2, $3, $4)", [HABIT, day(0), ME, FRIEND])).rejects.toThrow(/row-level security/)
  })
})
