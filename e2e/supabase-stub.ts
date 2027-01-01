import type { BrowserContext, Route } from "@playwright/test"

// Just enough of Supabase Auth and PostgREST for this app, held in memory per test.

export type Row = Record<string, unknown>
type Table = "profiles" | "prayer_ledger" | "fasting_ledger" | "habits" | "habit_logs" | "habit_groups" | "habit_group_members" | "habit_member_logs" | "habit_imports" | "habit_reflections" | "habit_notes" | "habit_cheers"

export const UID = "00000000-0000-4000-8000-000000000001"

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")
const FAR_FUTURE = 4102444800 // 2100-01-01
const ACCESS_TOKEN = [
  encode({ alg: "HS256", typ: "JWT" }),
  encode({ sub: UID, exp: FAR_FUTURE, role: "authenticated" }),
  "signature",
].join(".")

export const USER = { id: UID, email: "test@example.com", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" }
export const SESSION = {
  access_token: ACCESS_TOKEN,
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: FAR_FUTURE,
  user: USER,
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
}

// What the database fills in
const DEFAULTS: Partial<Record<Table, Row>> = {
  habit_groups: { invite_code: "NEWGROUP", created_by: UID },
  habit_group_members: { user_id: UID },
}

// Timestamps come in as both "...Z" and "+00:00", so dates are compared as instants.
function compare(a: unknown, b: string): number {
  const [x, y] = [Date.parse(String(a)), Date.parse(b)]
  return Number.isNaN(x) || Number.isNaN(y) ? String(a).localeCompare(b) : x - y
}

function matches(row: Row, column: string, expr: string): boolean {
  const dot = expr.indexOf(".")
  const [op, value] = [expr.slice(0, dot), expr.slice(dot + 1)]
  const cell = row[column] ?? null
  if (op === "is") return cell === null
  if (cell === null) return false
  if (op === "eq") return String(cell) === value
  if (op === "in") return value.slice(1, -1).split(",").includes(String(cell))
  if (op === "neq") return String(cell) !== value
  if (op === "gte") return compare(cell, value) >= 0
  if (op === "lte") return compare(cell, value) <= 0
  throw new Error(`Unsupported filter ${column}=${expr}`)
}

// or=(and(a.gte.1,a.lte.2),and(a.is.null,...))
function matchesOr(row: Row, value: string): boolean {
  return [...value.matchAll(/and\(([^)]*)\)/g)].some(([, group]) =>
    group.split(",").every((term) => {
      const dot = term.indexOf(".")
      return matches(row, term.slice(0, dot), term.slice(dot + 1))
    })
  )
}

export class SupabaseStub {
  offline = false
  tables: Record<Table, Row[]> = { profiles: [], prayer_ledger: [], fasting_ledger: [], habits: [], habit_logs: [], habit_groups: [], habit_group_members: [], habit_member_logs: [], habit_imports: [], habit_reflections: [], habit_notes: [], habit_cheers: [] }
  // What another member shares, out of sight until this user joins with the group's code
  hiddenGroups: Row[] = []
  hiddenHabits: Row[] = []
  hiddenMembers: Row[] = []
  // The habit tables exist but the app was not given access to them
  habitsDenied = false
  // Migration 13 has not run
  noReflections = false
  // Every request that reached the "server", as "METHOD path"
  calls: string[] = []

  async attach(context: BrowserContext) {
    // The apps that fill in habits: out of reach unless a spec answers for them
    await context.route(/^https:\/\/(nafahat\.lzadhito\.com|sidequest\.stub)\//, (route) => route.abort())
    await context.route("https://stub.supabase.co/**", (route) => this.handle(route))
  }

  seedPrayer(row: Row) {
    this.tables.prayer_ledger.push({ id: crypto.randomUUID(), user_id: UID, anchor: null, ...row })
  }

  seedFasting(row: Row) {
    this.tables.fasting_ledger.push({ id: crypto.randomUUID(), user_id: UID, fasted_on: null, ...row })
  }

  added(table: Table, entry_type: string) {
    return this.tables[table].filter((r) => r.entry_type === entry_type)
  }

  private async handle(route: Route) {
    if (this.offline) return route.abort("internetdisconnected")
    const request = route.request()
    const method = request.method()
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(request.url())
    this.calls.push(`${method} ${url.pathname}`)

    const reply = (status: number, body?: unknown) =>
      route.fulfill({
        status,
        headers: { ...CORS, "content-type": "application/json" },
        body: body === undefined ? "" : JSON.stringify(body),
      })

    if (url.pathname.startsWith("/auth/v1/")) {
      const path = url.pathname.slice("/auth/v1/".length)
      if (path === "token") return reply(200, SESSION)
      if (path === "user") return reply(200, USER)
      if (path === "logout") return reply(204)
      return reply(404, { message: path })
    }

    const path = url.pathname.slice("/rest/v1/".length)
    if (path === "rpc/delete_account") {
      this.tables = { profiles: [], prayer_ledger: [], fasting_ledger: [], habits: [], habit_logs: [], habit_groups: [], habit_group_members: [], habit_member_logs: [], habit_imports: [], habit_reflections: [], habit_notes: [], habit_cheers: [] }
      return reply(204)
    }

    if (path === "rpc/join_habit_group") {
      const { code } = request.postDataJSON() as { code: string }
      const group = this.hiddenGroups.find((g) => g.invite_code === code)
      if (!group) return reply(400, { code: "P0001", message: "invite code not found" })
      this.tables.habit_groups.push(group)
      this.tables.habits.push(...this.hiddenHabits)
      this.tables.habit_group_members.push(...this.hiddenMembers, { group_id: group.id, user_id: UID, name: null })
      return reply(200, group.id)
    }

    if (path === "rpc/set_habit_member_name") {
      const { new_name } = request.postDataJSON() as { new_name: string }
      for (const member of this.tables.habit_group_members) if (member.user_id === UID) member.name = new_name
      return reply(204)
    }

    if (path === "rpc/habit_invite_preview") {
      const { code } = request.postDataJSON() as { code: string }
      const group = this.hiddenGroups.find((g) => g.invite_code === code)
      if (!group) return reply(200, null)
      return reply(200, {
        name: group.name,
        inviter: this.hiddenMembers[0]?.name ?? null,
        count: this.hiddenMembers.length,
        habits: this.hiddenHabits.map((h) => ({ name: h.name, kind: h.kind, target: h.target, unit: null })),
      })
    }

    // The group changes, as far as this user's own screen sees them
    if (path === "rpc/leave_habit_group") {
      const { gid } = request.postDataJSON() as { gid: string }
      this.tables.habit_groups = this.tables.habit_groups.filter((g) => g.id !== gid)
      this.tables.habit_group_members = this.tables.habit_group_members.filter((m) => m.group_id !== gid)
      this.tables.habits = this.tables.habits.filter((h) => h.group_id !== gid || h.user_id === UID)
      for (const h of this.tables.habits) if (h.group_id === gid) h.group_id = null
      return reply(204)
    }
    if (path === "rpc/remove_habit_group_member") {
      const { gid, member } = request.postDataJSON() as { gid: string; member: string }
      this.tables.habit_group_members = this.tables.habit_group_members.filter((m) => m.group_id !== gid || m.user_id !== member)
      return reply(204)
    }
    if (path === "rpc/new_invite_code") {
      const { gid } = request.postDataJSON() as { gid: string }
      for (const g of this.tables.habit_groups) if (g.id === gid) g.invite_code = "FRESH123"
      return reply(200, "FRESH123")
    }

    const table = path as Table
    if (this.habitsDenied && table.startsWith("habit")) {
      return reply(403, { code: "42501", message: `permission denied for table ${table}` })
    }
    if (this.noReflections && table === "habit_reflections") {
      return reply(404, { code: "PGRST205", message: "Could not find the table" })
    }
    const headers = await request.allHeaders()
    const single = headers.accept?.includes("vnd.pgrst.object")
    const respond = (rows: Row[], status = 200) => {
      if (!single) return reply(status, rows)
      return rows.length === 1
        ? reply(status, rows[0])
        : reply(406, { code: "PGRST116", message: "not one row", details: `Results contain ${rows.length} rows` })
    }
    const selected = () =>
      this.tables[table].filter((row) =>
        [...url.searchParams].every(([key, value]) => {
          if (["select", "order", "offset", "limit", "on_conflict", "columns"].includes(key)) return true
          return key === "or" ? matchesOr(row, value) : matches(row, key, value)
        })
      )

    if (method === "GET") {
      let rows = selected()
      const order = url.searchParams.get("order")
      if (order) {
        const [column, direction] = order.split(".")
        rows = [...rows].sort((a, b) => compare(a[column], String(b[column])) * (direction === "desc" ? -1 : 1))
      }
      const offset = Number(url.searchParams.get("offset") ?? 0)
      const limit = Number(url.searchParams.get("limit") ?? Infinity)
      return respond(rows.slice(offset, offset + limit))
    }

    if (method === "POST") {
      const body = request.postDataJSON() as Row | Row[]
      const incoming = Array.isArray(body) ? body : [body]
      const key = url.searchParams.get("on_conflict") ?? "id"
      const upsert = headers.prefer?.includes("merge-duplicates")
      const ignore = headers.prefer?.includes("ignore-duplicates")
      const stored: Row[] = []
      for (const row of incoming) {
        const keys = key.split(",")
        const existing = keys.some((k) => row[k] === undefined)
          ? undefined
          : this.tables[table].find((r) => keys.every((k) => r[k] === row[k]))
        if (existing && ignore) continue
        if (existing && !upsert) return reply(409, { code: "23505", message: "duplicate key" })
        if (existing) stored.push(Object.assign(existing, row))
        else {
          const created = { id: crypto.randomUUID(), logged_at: "2026-03-12T11:30:00Z", ...DEFAULTS[table], ...row }
          this.tables[table].push(created)
          stored.push(created)
        }
      }
      return headers.prefer?.includes("return=representation") ? respond(stored, 201) : reply(201)
    }

    const targets = selected()
    if (method === "PATCH") {
      for (const row of targets) Object.assign(row, request.postDataJSON())
      return reply(204)
    }
    if (method === "DELETE") {
      this.tables[table] = this.tables[table].filter((row) => !targets.includes(row))
      return reply(204)
    }
    return reply(405)
  }
}
